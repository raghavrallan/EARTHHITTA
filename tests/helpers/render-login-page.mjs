/**
 * Renders /login under feature-test stubs so AuthFlash + Notice copy can be
 * asserted as HTML (no Next request, no StoreFrame network).
 */
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const require = createRequire(join(repoRoot, "package.json"));
const ts = require("typescript");

const reactUrl = pathToFileURL(require.resolve("react")).href;
const jsxUrl = pathToFileURL(require.resolve("react/jsx-runtime")).href;
const reactDomServerUrl = pathToFileURL(require.resolve("react-dom/server")).href;

function transpile(relPath, outFile, rewrites = {}) {
  let rewritten = ts.transpileModule(readFileSync(join(repoRoot, relPath), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: relPath,
  }).outputText;

  rewritten = rewritten
    .replaceAll('from "react"', `from ${JSON.stringify(reactUrl)}`)
    .replaceAll("from 'react'", `from ${JSON.stringify(reactUrl)}`)
    .replaceAll('from "react/jsx-runtime"', `from ${JSON.stringify(jsxUrl)}`)
    .replaceAll("from 'react/jsx-runtime'", `from ${JSON.stringify(jsxUrl)}`);

  for (const [from, to] of Object.entries(rewrites)) {
    rewritten = rewritten.replaceAll(`from "${from}"`, `from ${JSON.stringify(to)}`);
    rewritten = rewritten.replaceAll(`from '${from}'`, `from ${JSON.stringify(to)}`);
  }

  writeFileSync(outFile, rewritten);
}

async function streamToString(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let html = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
  }
  return html;
}

let cached;

async function loadLoginPage() {
  if (cached) {
    return cached;
  }

  const dir = mkdtempSync(join(tmpdir(), "earthhitta-login-render-"));
  const stubs = {
    link: join(dir, "link.mjs"),
    toast: join(dir, "toast.mjs"),
    flash: join(dir, "flash.mjs"),
    notice: join(dir, "notice.mjs"),
    panel: join(dir, "panel.mjs"),
    forms: join(dir, "forms.mjs"),
    frame: join(dir, "frame.mjs"),
    loading: join(dir, "loading.mjs"),
    auth: join(dir, "auth.mjs"),
    nav: join(dir, "nav.mjs"),
    seo: join(dir, "seo.mjs"),
    navigation: join(dir, "navigation-next.mjs"),
    page: join(dir, "login-page.mjs"),
  };

  writeFileSync(
    stubs.link,
    `import { createElement } from ${JSON.stringify(reactUrl)};
export default function Link({ href, children, className }) {
  return createElement("a", { href, className }, children);
}
`,
  );
  writeFileSync(
    stubs.frame,
    `import { createElement } from ${JSON.stringify(reactUrl)};
export function StoreFrame({ children }) {
  return createElement("div", { "data-store-frame": "1" }, children);
}
`,
  );
  writeFileSync(
    stubs.loading,
    `import { createElement } from ${JSON.stringify(reactUrl)};
export function RouteLoading() {
  return createElement("div", { "data-route-loading": "1" }, "loading");
}
`,
  );
  writeFileSync(
    stubs.forms,
    `import { createElement } from ${JSON.stringify(reactUrl)};
export function LoginForm() {
  return createElement("form", { "data-login-form": "1" });
}
`,
  );
  writeFileSync(stubs.auth, `export async function getProfile() { return null; }\n`);
  writeFileSync(
    stubs.nav,
    `export function safeNext(value, fallback = "/account") {
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\\\")) {
    return value;
  }
  return fallback;
}
`,
  );
  writeFileSync(stubs.seo, `export function privatePageMetadata() { return {}; }\n`);
  writeFileSync(
    stubs.navigation,
    `export function redirect(url) {
  const err = new Error("NEXT_REDIRECT:" + url);
  err.digest = "NEXT_REDIRECT;replace;" + url + ";307;";
  throw err;
}
`,
  );
  writeFileSync(
    stubs.notice,
    `import { createElement } from ${JSON.stringify(reactUrl)};
export function Notice({ tone, children, id }) {
  return createElement(
    "p",
    { id, role: tone === "error" ? "alert" : "status", "data-notice": tone },
    children,
  );
}
export function Field() { return null; }
export const fieldClass = "";
export const primaryButton = "";
`,
  );

  transpile("components/ui/toast.tsx", stubs.toast);
  transpile("components/auth/auth-flash.tsx", stubs.flash, {
    "@/components/ui/toast": pathToFileURL(stubs.toast).href,
    "next/link": pathToFileURL(stubs.link).href,
  });
  transpile("components/auth/auth-panel.tsx", stubs.panel);
  transpile("app/login/page.tsx", stubs.page, {
    "next/link": pathToFileURL(stubs.link).href,
    "next/navigation": pathToFileURL(stubs.navigation).href,
    "@/components/auth/auth-flash": pathToFileURL(stubs.flash).href,
    "@/components/auth/auth-panel": pathToFileURL(stubs.panel).href,
    "@/components/auth/forms": pathToFileURL(stubs.forms).href,
    "@/components/storefront/route-loading": pathToFileURL(stubs.loading).href,
    "@/components/storefront/store-frame": pathToFileURL(stubs.frame).href,
    "@/components/ui/forms": pathToFileURL(stubs.notice).href,
    "@/lib/auth": pathToFileURL(stubs.auth).href,
    "@/lib/navigation": pathToFileURL(stubs.nav).href,
    "@/lib/seo": pathToFileURL(stubs.seo).href,
  });

  const { createElement } = await import(reactUrl);
  const { renderToReadableStream } = await import(reactDomServerUrl);
  const { default: LoginPage } = await import(pathToFileURL(stubs.page).href);

  cached = { createElement, renderToReadableStream, LoginPage };
  return cached;
}

/**
 * @param {Record<string, string | string[] | undefined>} searchParams
 * @returns {Promise<string>}
 */
export async function renderLoginPage(searchParams = {}) {
  const { createElement, renderToReadableStream, LoginPage } = await loadLoginPage();
  const element = createElement(LoginPage, {
    searchParams: Promise.resolve(searchParams),
  });
  const stream = await renderToReadableStream(element);
  await stream.allReady;
  return streamToString(stream);
}
