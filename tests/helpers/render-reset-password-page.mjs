/**
 * Renders /reset-password under feature-test stubs so expired vs recovery
 * UI can be asserted as HTML. Session comes from globalThis.__featureTest.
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
const authStubUrl = pathToFileURL(join(repoRoot, "tests/stubs/lib-auth.mjs")).href;
const supabaseStubUrl = pathToFileURL(join(repoRoot, "tests/stubs/lib-supabase-server.mjs")).href;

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

async function loadResetPage() {
  if (cached) {
    return cached;
  }

  const dir = mkdtempSync(join(tmpdir(), "earthhitta-reset-render-"));
  const stubs = {
    link: join(dir, "link.mjs"),
    panel: join(dir, "panel.mjs"),
    forms: join(dir, "forms.mjs"),
    notice: join(dir, "notice.mjs"),
    frame: join(dir, "frame.mjs"),
    loading: join(dir, "loading.mjs"),
    seo: join(dir, "seo.mjs"),
    access: join(dir, "auth-access.mjs"),
    recovery: join(dir, "recovery.mjs"),
    page: join(dir, "reset-page.mjs"),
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
export function ResetForm() {
  return createElement("form", { "data-reset-form": "1" }, "Save password");
}
`,
  );
  writeFileSync(stubs.seo, `export function privatePageMetadata() { return {}; }\n`);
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
`,
  );

  transpile("components/auth/auth-panel.tsx", stubs.panel);
  transpile("lib/auth-access.ts", stubs.access, {
    "@/lib/supabase/server": supabaseStubUrl,
  });
  transpile("lib/auth-recovery-session.ts", stubs.recovery, {
    "@/lib/auth": authStubUrl,
    "@/lib/auth-access": pathToFileURL(stubs.access).href,
    "@/lib/supabase/server": supabaseStubUrl,
  });
  transpile("app/reset-password/page.tsx", stubs.page, {
    "next/link": pathToFileURL(stubs.link).href,
    "@/components/auth/auth-panel": pathToFileURL(stubs.panel).href,
    "@/components/auth/forms": pathToFileURL(stubs.forms).href,
    "@/components/storefront/route-loading": pathToFileURL(stubs.loading).href,
    "@/components/storefront/store-frame": pathToFileURL(stubs.frame).href,
    "@/components/ui/forms": pathToFileURL(stubs.notice).href,
    "@/lib/auth": authStubUrl,
    "@/lib/auth-recovery-session": pathToFileURL(stubs.recovery).href,
    "@/lib/seo": pathToFileURL(stubs.seo).href,
  });

  const { createElement } = await import(reactUrl);
  const { renderToReadableStream } = await import(reactDomServerUrl);
  const { default: ResetPasswordPage } = await import(pathToFileURL(stubs.page).href);

  cached = { createElement, renderToReadableStream, ResetPasswordPage };
  return cached;
}

/** @returns {Promise<string>} */
export async function renderResetPasswordPage() {
  const { createElement, renderToReadableStream, ResetPasswordPage } = await loadResetPage();
  const stream = await renderToReadableStream(createElement(ResetPasswordPage));
  await stream.allReady;
  return streamToString(stream);
}
