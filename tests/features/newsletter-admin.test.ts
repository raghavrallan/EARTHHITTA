// feature: newsletter-admin
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";
import {
  NEWSLETTER_UNSUBSCRIBE_SECRET_ENV,
  buildNewsletterCsv,
  buildNewsletterUnsubscribeUrl,
  getNewsletterUnsubscribeSecret,
  newsletterCsvEscape,
  newsletterStatusLabel,
  newsletterSubscriberStatus,
  normalizeNewsletterEmail,
  parseNewsletterStatusFilter,
  signNewsletterUnsubscribeToken,
  verifyNewsletterUnsubscribeToken,
} from "../../lib/newsletter.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

const SECRET = "newsletter-admin-feature-test-secret";
const OTHER_SECRET = "newsletter-admin-other-secret";

const envKeys = [
  NEWSLETTER_UNSUBSCRIBE_SECRET_ENV,
  "NEXT_PUBLIC_SITE_URL",
  "VERCEL_ENV",
  "VERCEL_URL",
] as const;

const savedEnv = new Map<string, string | undefined>();

function snapshotEnv() {
  for (const key of envKeys) {
    savedEnv.set(key, process.env[key]);
  }
}

function restoreEnv() {
  for (const key of envKeys) {
    const value = savedEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

snapshotEnv();
afterEach(async () => {
  restoreEnv();
});

function hmacBase64Url(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("base64url");
}

function tokenFor(email: string, secret = SECRET): string {
  return signNewsletterUnsubscribeToken(email, secret);
}

// --- normalize / secret ------------------------------------------------------

test("normalizeNewsletterEmail trims and lowercases without validating shape", () => {
  assert.equal(normalizeNewsletterEmail("  Buyer@Example.com "), "buyer@example.com");
  assert.equal(normalizeNewsletterEmail("already.lower"), "already.lower");
  assert.equal(normalizeNewsletterEmail("   "), "");
});

test("getNewsletterUnsubscribeSecret fails closed for missing blank and whitespace", () => {
  delete process.env[NEWSLETTER_UNSUBSCRIBE_SECRET_ENV];
  assert.equal(getNewsletterUnsubscribeSecret(), null);

  process.env[NEWSLETTER_UNSUBSCRIBE_SECRET_ENV] = "";
  assert.equal(getNewsletterUnsubscribeSecret(), null);

  process.env[NEWSLETTER_UNSUBSCRIBE_SECRET_ENV] = "   \t  ";
  assert.equal(getNewsletterUnsubscribeSecret(), null);

  process.env[NEWSLETTER_UNSUBSCRIBE_SECRET_ENV] = `  ${SECRET}  `;
  assert.equal(getNewsletterUnsubscribeSecret(), SECRET);

  const custom = { [NEWSLETTER_UNSUBSCRIBE_SECRET_ENV]: SECRET } as unknown as NodeJS.ProcessEnv;
  assert.equal(getNewsletterUnsubscribeSecret(custom), SECRET);
  assert.equal(getNewsletterUnsubscribeSecret({} as unknown as NodeJS.ProcessEnv), null);
});

// --- HMAC sign / verify ------------------------------------------------------

test("sign and verify round-trip with case and whitespace normalization on email", () => {
  const token = tokenFor("  Buyer@Example.COM ");
  assert.match(token, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.equal(verifyNewsletterUnsubscribeToken(token, SECRET), "buyer@example.com");

  const padded = `  ${token}  `;
  assert.equal(verifyNewsletterUnsubscribeToken(padded, SECRET), "buyer@example.com");
});

test("signNewsletterUnsubscribeToken rejects empty email or secret", () => {
  assert.throws(() => signNewsletterUnsubscribeToken("", SECRET), /Cannot sign/);
  assert.throws(() => signNewsletterUnsubscribeToken("   ", SECRET), /Cannot sign/);
  assert.throws(() => signNewsletterUnsubscribeToken("buyer@example.com", ""), /Cannot sign/);
});

test("verifyNewsletterUnsubscribeToken fails closed for missing blank and whitespace inputs", () => {
  const token = tokenFor("buyer@example.com");
  assert.equal(verifyNewsletterUnsubscribeToken(null, SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(undefined, SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken("", SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken("   ", SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(token, null), null);
  assert.equal(verifyNewsletterUnsubscribeToken(token, undefined), null);
  assert.equal(verifyNewsletterUnsubscribeToken(token, ""), null);
});

test("verifyNewsletterUnsubscribeToken rejects tampered signature and wrong secret", () => {
  const token = tokenFor("buyer@example.com");
  const [payload, signature] = token.split(".");
  assert.ok(payload && signature);

  const flipped =
    signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A");
  assert.equal(verifyNewsletterUnsubscribeToken(`${payload}.${flipped}`, SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(token, OTHER_SECRET), null);
});

test("verifyNewsletterUnsubscribeToken rejects tampered payload and non-normalized payload", () => {
  const email = "buyer@example.com";
  const goodPayload = Buffer.from(email, "utf8").toString("base64url");
  const signature = hmacBase64Url(SECRET, email);

  const otherPayload = Buffer.from("other@example.com", "utf8").toString("base64url");
  assert.equal(
    verifyNewsletterUnsubscribeToken(`${otherPayload}.${signature}`, SECRET),
    null,
  );

  const upperPayload = Buffer.from("Buyer@Example.com", "utf8").toString("base64url");
  const upperSig = hmacBase64Url(SECRET, "Buyer@Example.com");
  assert.equal(verifyNewsletterUnsubscribeToken(`${upperPayload}.${upperSig}`, SECRET), null);

  // Signature matches normalized email but payload is not the normalized form.
  assert.equal(
    verifyNewsletterUnsubscribeToken(`${upperPayload}.${signature}`, SECRET),
    null,
  );

  assert.equal(verifyNewsletterUnsubscribeToken(`${goodPayload}.${signature}`, SECRET), email);
});

test("verifyNewsletterUnsubscribeToken rejects malformed tokens", () => {
  const email = "buyer@example.com";
  const payload = Buffer.from(email, "utf8").toString("base64url");
  const signature = hmacBase64Url(SECRET, email);

  assert.equal(verifyNewsletterUnsubscribeToken("no-separator", SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(".onlysignature", SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken("onlypayload.", SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(`${payload}.${signature}.extra`, SECRET), null);

  // Truncated / wrong-length signature fails the length check before HMAC compare.
  assert.equal(verifyNewsletterUnsubscribeToken(`${payload}.${signature.slice(0, 8)}`, SECRET), null);
  assert.equal(verifyNewsletterUnsubscribeToken(`${payload}.${signature}abcd`, SECRET), null);

  // Empty decoded payload after base64url decode.
  assert.equal(verifyNewsletterUnsubscribeToken(`.${signature}`, SECRET), null);

  // Payload that decodes to whitespace-only email.
  const blankPayload = Buffer.from("   ", "utf8").toString("base64url");
  assert.equal(
    verifyNewsletterUnsubscribeToken(`${blankPayload}.${hmacBase64Url(SECRET, "")}`, SECRET),
    null,
  );
});

// --- unsubscribe URL ---------------------------------------------------------

test("buildNewsletterUnsubscribeUrl encodes the token and strips a trailing slash on the site origin", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://earthhitta.test/";
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_URL;

  const url = buildNewsletterUnsubscribeUrl("Buyer@Example.com", SECRET);
  const parsed = new URL(url);
  assert.equal(parsed.origin, "https://earthhitta.test");
  assert.equal(parsed.pathname, "/api/newsletter/unsubscribe");
  const token = parsed.searchParams.get("token");
  assert.ok(token);
  assert.equal(verifyNewsletterUnsubscribeToken(token, SECRET), "buyer@example.com");
  assert.equal(token, encodeURIComponent(token) === token ? token : decodeURIComponent(token));
});

test("buildNewsletterUnsubscribeUrl fails closed when the secret is blank", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://earthhitta.test";
  assert.throws(() => buildNewsletterUnsubscribeUrl("buyer@example.com", ""), /Cannot sign/);
});

// --- status filter / labels --------------------------------------------------

test("parseNewsletterStatusFilter accepts active unsubscribed all and defaults unknown values", () => {
  assert.equal(parseNewsletterStatusFilter("active"), "active");
  assert.equal(parseNewsletterStatusFilter("ACTIVE"), "active");
  assert.equal(parseNewsletterStatusFilter("  Unsubscribed "), "unsubscribed");
  assert.equal(parseNewsletterStatusFilter("all"), "all");
  assert.equal(parseNewsletterStatusFilter("ALL"), "all");
  assert.equal(parseNewsletterStatusFilter(null), "all");
  assert.equal(parseNewsletterStatusFilter(undefined), "all");
  assert.equal(parseNewsletterStatusFilter(""), "all");
  assert.equal(parseNewsletterStatusFilter("   "), "all");
  assert.equal(parseNewsletterStatusFilter("pending"), "all");
  assert.equal(parseNewsletterStatusFilter("cancelled"), "all");
});

test("newsletterSubscriberStatus and newsletterStatusLabel map null vs timestamp", () => {
  assert.equal(newsletterSubscriberStatus(null), "active");
  assert.equal(newsletterSubscriberStatus(undefined), "active");
  assert.equal(newsletterSubscriberStatus(""), "active");
  const stamp = new Date(Date.now() - 60_000).toISOString();
  assert.equal(newsletterSubscriberStatus(stamp), "unsubscribed");
  assert.equal(newsletterStatusLabel("active"), "Active");
  assert.equal(newsletterStatusLabel("unsubscribed"), "Unsubscribed");
});

// --- CSV ---------------------------------------------------------------------

test("newsletterCsvEscape neutralizes formula injection and quotes RFC 4180 specials", () => {
  assert.equal(newsletterCsvEscape("plain"), "plain");
  assert.equal(newsletterCsvEscape("=SUM(1)"), `"'=SUM(1)"`);
  assert.equal(newsletterCsvEscape("+cmd"), `"'+cmd"`);
  assert.equal(newsletterCsvEscape("-1+1"), `"'-1+1"`);
  assert.equal(newsletterCsvEscape("@ref"), `"'@ref"`);
  assert.equal(newsletterCsvEscape("\tTAB"), `"'\tTAB"`);
  assert.equal(newsletterCsvEscape("\rCR"), `"'\rCR"`);
  assert.equal(newsletterCsvEscape('say "hi"'), `"say ""hi"""`);
  assert.equal(newsletterCsvEscape("a,b"), `"a,b"`);
  assert.equal(newsletterCsvEscape("line1\nline2"), `"line1\nline2"`);
  assert.equal(newsletterCsvEscape("line1\r\nline2"), `"line1\r\nline2"`);
});

test("buildNewsletterCsv emits header rows status and empty list ending newline", () => {
  const empty = buildNewsletterCsv([]);
  assert.equal(empty, "Email,Subscribed at,Status,Unsubscribed at\n");

  const created = new Date(Date.now() - 120_000).toISOString();
  const left = new Date(Date.now() - 30_000).toISOString();
  const csv = buildNewsletterCsv([
    { email: "active@example.com", created_at: created, unsubscribed_at: null },
    { email: "=evil@example.com", created_at: created, unsubscribed_at: left },
    { email: 'quote,"comma"@example.com', created_at: created, unsubscribed_at: null },
  ]);

  const lines = csv.trimEnd().split("\n");
  assert.equal(lines[0], "Email,Subscribed at,Status,Unsubscribed at");
  assert.equal(lines[1], `active@example.com,${created},Active,`);
  assert.equal(lines[2], `"'=evil@example.com",${created},Unsubscribed,${left}`);
  assert.equal(lines[3], `"quote,""comma""@example.com",${created},Active,`);
  assert.ok(csv.endsWith("\n"));
});

// --- wiring / migration contracts --------------------------------------------

test("newsletter unsubscribe migration adds nullable unsubscribed_at without public UPDATE policy", () => {
  const sql = readRepo("supabase/migrations/20261224210000_newsletter_unsubscribe.sql");
  assert.match(sql, /add column if not exists unsubscribed_at timestamptz/i);
  assert.match(sql, /Does not change insert\/select RLS/i);
  assert.match(sql, /No public UPDATE policy/i);
  assert.doesNotMatch(sql, /create policy[\s\S]*update/i);
});

test("admin newsletter desk and export gate on requireAdmin and strip search wildcards", () => {
  const page = readRepo("app/admin/newsletter/page.tsx");
  const exportRoute = readRepo("app/admin/newsletter/export/route.ts");
  const unsubscribe = readRepo("app/api/newsletter/unsubscribe/route.ts");

  assert.match(page, /await requireAdmin\(\)/);
  assert.match(page, /parseNewsletterStatusFilter/);
  assert.match(page, /\.is\("unsubscribed_at", null\)/);
  assert.match(page, /\.not\("unsubscribed_at", "is", null\)/);
  assert.match(page, /ilike\("email", `%\$\{query\.replaceAll\("%", ""\)\.replaceAll\("_", ""\)\}%`\)/);

  assert.match(exportRoute, /await requireAdmin\(\)/);
  assert.match(exportRoute, /buildNewsletterCsv/);
  assert.match(exportRoute, /ilike\("email", `%\$\{q\.replaceAll\("%", ""\)\.replaceAll\("_", ""\)\}%`\)/);

  assert.match(unsubscribe, /verifyNewsletterUnsubscribeToken/);
  assert.match(unsubscribe, /createServiceClient/);
  assert.match(unsubscribe, /unsubscribed_at: new Date\(\)\.toISOString\(\)/);
  assert.match(unsubscribe, /status,\s*400|htmlPage\([\s\S]*400/);
});

test("desk chrome links to the newsletter admin route", () => {
  const chrome = readRepo("app/admin/desk-chrome.tsx");
  assert.match(chrome, /\/admin\/newsletter/);
});
