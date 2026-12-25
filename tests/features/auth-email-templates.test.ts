// feature: auth-email-templates
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const CONFIRMATION_PATH = "supabase/templates/confirmation.html";
const RECOVERY_PATH = "supabase/templates/recovery.html";
const CONFIG_PATH = "supabase/config.jsonc";
const CONFIRMATION_URL_EXPR = "{{ .ConfirmationURL }}";

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

function goTemplateExpressions(html: string): string[] {
  return [...html.matchAll(/\{\{[\s\S]*?\}\}/g)].map((match) => match[0]);
}

function assertSharedDesignAndHygiene(label: string, html: string) {
  assert.equal(html.includes("<!DOCTYPE html>"), true, `${label}: missing doctype`);
  assert.equal(html.includes("</html>"), true, `${label}: missing closing html`);

  assert.equal(html.includes("#f7f3eb"), true, `${label}: missing canvas #f7f3eb`);
  assert.equal(html.includes("#fffdf8"), true, `${label}: missing card #fffdf8`);
  assert.equal(html.includes("#e6ddd0"), true, `${label}: missing border #e6ddd0`);
  assert.equal(html.includes("#1e3423"), true, `${label}: missing CTA #1e3423`);
  assert.equal(html.includes("Georgia"), true, `${label}: missing Georgia serif`);
  assert.match(
    html,
    />\s*Earthhitta\s*</,
    `${label}: missing Earthhitta eyebrow`,
  );
  assert.equal(
    html.includes("display:none"),
    true,
    `${label}: missing hidden preheader`,
  );
  assert.equal(
    html.includes("If you did not request this, you can safely ignore this email."),
    true,
    `${label}: missing ignore-if-unsolicited note`,
  );

  const exprs = goTemplateExpressions(html);
  assert.equal(exprs.length > 0, true, `${label}: expected ConfirmationURL expressions`);
  for (const expr of exprs) {
    assert.equal(
      expr,
      CONFIRMATION_URL_EXPR,
      `${label}: unexpected Go template expression ${expr}`,
    );
  }
  assert.equal(
    html.includes(`href="${CONFIRMATION_URL_EXPR}"`),
    true,
    `${label}: CTA/fallback href must use ConfirmationURL`,
  );
  assert.equal(
    (html.match(new RegExp(`href="${CONFIRMATION_URL_EXPR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "g")) ?? [])
      .length,
    2,
    `${label}: expected ConfirmationURL on CTA button href and plain-URL fallback href`,
  );
  assert.equal(
    html.includes(`>${CONFIRMATION_URL_EXPR}</a>`),
    true,
    `${label}: plain-URL fallback link text must be ConfirmationURL`,
  );

  assert.equal(/<script\b/i.test(html), false, `${label}: must not contain <script`);
  assert.equal(/\son\w+\s*=/i.test(html), false, `${label}: must not contain inline JS handlers`);
  assert.equal(/javascript:/i.test(html), false, `${label}: must not contain javascript:`);
  assert.equal(/<img\b/i.test(html), false, `${label}: must not contain <img`);
  assert.equal(/https?:\/\//i.test(html), false, `${label}: must not contain external http(s) URLs`);
  assert.equal(html.includes("vercel.app"), false, `${label}: must not contain vercel.app`);
  assert.equal(html.includes("service_role"), false, `${label}: must not contain service_role`);
  assert.equal(html.includes("SUPABASE_"), false, `${label}: must not contain SUPABASE_`);
  assert.equal(html.includes("LOCAL_ADMIN_"), false, `${label}: must not contain LOCAL_ADMIN_`);
  assert.equal(html.includes("eyJ"), false, `${label}: must not contain JWT-like eyJ marker`);
}

test("confirmation and recovery Auth email templates exist as distinct branded HTML documents", () => {
  assert.equal(existsSync(join(repoRoot, CONFIRMATION_PATH)), true);
  assert.equal(existsSync(join(repoRoot, RECOVERY_PATH)), true);

  const confirmation = readRepo(CONFIRMATION_PATH);
  const recovery = readRepo(RECOVERY_PATH);

  assertSharedDesignAndHygiene("confirmation", confirmation);
  assertSharedDesignAndHygiene("recovery", recovery);

  assert.equal(
    confirmation.includes("<title>Confirm your Earthhitta account</title>"),
    true,
  );
  assert.equal(confirmation.includes("Confirm your email"), true);
  assert.equal(confirmation.includes("Confirm email address"), true);
  assert.equal(
    confirmation.includes("Confirm your Earthhitta account to finish signing up"),
    true,
  );

  assert.equal(
    recovery.includes("<title>Reset your Earthhitta password</title>"),
    true,
  );
  assert.equal(recovery.includes("Reset your password"), true);
  assert.match(recovery, />\s*Reset password\s*</);
  assert.equal(
    recovery.includes("Reset your Earthhitta password with a secure one-time link"),
    true,
  );

  assert.notEqual(
    confirmation.match(/<title>([^<]*)<\/title>/)?.[1],
    recovery.match(/<title>([^<]*)<\/title>/)?.[1],
  );
  assert.equal(recovery.includes("Confirm email address"), false);
  assert.equal(confirmation.includes("Reset password"), false);
});

test("supabase/config.jsonc wires confirmation and recovery templates to existing content_path files", () => {
  const config = readRepo(CONFIG_PATH);

  assert.match(
    config,
    /"confirmation"\s*:\s*\{[\s\S]*?"subject"\s*:\s*"Confirm your Earthhitta account"[\s\S]*?"content_path"\s*:\s*"\.\/supabase\/templates\/confirmation\.html"/,
  );
  assert.match(
    config,
    /"recovery"\s*:\s*\{[\s\S]*?"subject"\s*:\s*"Reset your Earthhitta password"[\s\S]*?"content_path"\s*:\s*"\.\/supabase\/templates\/recovery\.html"/,
  );

  const confirmationPathMatch = config.match(
    /"confirmation"\s*:\s*\{[\s\S]*?"content_path"\s*:\s*"([^"]+)"/,
  );
  const recoveryPathMatch = config.match(
    /"recovery"\s*:\s*\{[\s\S]*?"content_path"\s*:\s*"([^"]+)"/,
  );
  assert.ok(confirmationPathMatch?.[1], "confirmation content_path missing");
  assert.ok(recoveryPathMatch?.[1], "recovery content_path missing");

  const confirmationRel = confirmationPathMatch[1].replace(/^\.\//, "");
  const recoveryRel = recoveryPathMatch[1].replace(/^\.\//, "");
  assert.equal(existsSync(join(repoRoot, confirmationRel)), true);
  assert.equal(existsSync(join(repoRoot, recoveryRel)), true);
  assert.equal(confirmationRel, CONFIRMATION_PATH);
  assert.equal(recoveryRel, RECOVERY_PATH);
});
