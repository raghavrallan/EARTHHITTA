// feature: material-symbols-nonblocking
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readRepo(relPath: string): string {
  return readFileSync(join(repoRoot, relPath), "utf8");
}

const MATERIAL_HREF_NEEDLE =
  "fonts.googleapis.com/css2?family=Material+Symbols+Outlined";

/** Tailwind / explicit size classes that yield a control hit area ≥ 24px. */
function hasMinHitArea24(className: string): boolean {
  if (/\bmin-[hw]-\[(?:2[4-9]|[3-9]\d)px\]\b/.test(className)) return true;
  if (/\b(?:h|w|size)-(?:[6-9]|1\d|2[0-4]|\[(?:2[4-9]|[3-9]\d)px\])\b/.test(className)) {
    return true;
  }
  if (/\bp-(?:1\.5|[2-9]|1\d)\b/.test(className)) return true;
  if (/\bpy-(?:1\.5|[2-9]|1\d)\b/.test(className) && /\bpx-/.test(className)) {
    return true;
  }
  if (/\bpx-(?:1\.5|[2-9]|1\d)\b/.test(className) && /\bpy-/.test(className)) {
    return true;
  }
  return false;
}

function extractOpeningTag(source: string, tag: "a" | "button" | "Link", nearby: RegExp): string {
  const match = nearby.exec(source);
  assert.ok(match, `expected nearby marker ${nearby} in source`);
  const tagStartName = tag === "Link" ? "Link" : tag;
  const before = source.slice(0, match.index);
  const start = before.lastIndexOf(`<${tagStartName}`);
  assert.ok(start >= 0, `expected <${tagStartName}> before ${nearby}`);
  const afterStart = source.slice(start);
  // Skip `>` inside `{…}` JSX expressions (e.g. `count <= 1`).
  let depth = 0;
  let end = -1;
  for (let i = 0; i < afterStart.length; i += 1) {
    const ch = afterStart[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === ">" && depth === 0) {
      end = i;
      break;
    }
  }
  assert.ok(end >= 0, `expected closing > for <${tagStartName}>`);
  return afterStart.slice(0, end + 1);
}

/** Drop block/line comments so doc examples do not trip attribute assertions. */
function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function assertIconOnlyControl(
  tag: string,
  opts: { label: RegExp; requireHitArea?: boolean },
): void {
  assert.match(tag, opts.label, `missing accessible name on ${tag}`);
  assert.match(tag, /\bicon-only\b/, `missing icon-only class on ${tag}`);
  if (opts.requireHitArea !== false) {
    assert.equal(hasMinHitArea24(tag), true, `hit area < 24px: ${tag}`);
  }
}

// --- Stylesheet URL + layout head wiring -------------------------------------

test("Material Symbols stylesheet URL uses display=block (not swap)", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  assert.match(link, /MATERIAL_SYMBOLS_STYLESHEET_HREF/);
  assert.match(link, /display=block/);
  assert.equal(link.includes("display=swap"), false);
  assert.match(link, new RegExp(MATERIAL_HREF_NEEDLE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("root layout uses MaterialSymbolsLink once, with noscript stylesheet fallback and no blocking Material link", () => {
  const layout = readRepo("app/layout.tsx");
  const linkComponent = readRepo("components/storefront/material-symbols-link.tsx");

  assert.match(layout, /MaterialSymbolsLink/);
  assert.match(layout, /MATERIAL_SYMBOLS_STYLESHEET_HREF/);
  assert.match(layout, /<MaterialSymbolsLink\s*\/>/);
  assert.match(
    layout,
    /<noscript>\s*<link\s+rel="stylesheet"\s+href=\{MATERIAL_SYMBOLS_STYLESHEET_HREF\}\s*\/>\s*<\/noscript>/,
  );

  assert.equal(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*Material\+Symbols/.test(layout),
    false,
    "layout must not keep a blocking Material Symbols stylesheet link",
  );
  assert.equal(
    /<link\b[^>]*href=\{?MATERIAL_SYMBOLS_STYLESHEET_HREF\}?[^>]*media=["']print["']/.test(layout),
    false,
    "print→all media swap lives in MaterialSymbolsLink, not a second layout link",
  );

  const componentStylesheetLinks = linkComponent.match(/<link\b[\s\S]*?\/>/g) ?? [];
  assert.equal(componentStylesheetLinks.length, 1, "MaterialSymbolsLink renders exactly one <link>");
  assert.match(componentStylesheetLinks[0]!, /rel="stylesheet"/);
  assert.match(componentStylesheetLinks[0]!, /media="print"/);
  assert.match(componentStylesheetLinks[0]!, /href=\{MATERIAL_SYMBOLS_STYLESHEET_HREF\}/);
});

test("MaterialSymbolsLink starts as media=print, has no inline onload string, and no React onLoad/onError props", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  const code = withoutComments(link);

  assert.match(code, /media="print"/);
  assert.match(code, /\.media\s*=\s*["']all["']/);

  // Load + error handled in one place (effect listeners), not duplicated as JSX props.
  assert.equal(
    /\bonLoad\s*=/.test(code),
    false,
    "onLoad prop removed — handle load via addEventListener only",
  );
  assert.equal(
    /\bonError\s*=/.test(code),
    false,
    "onError prop removed — handle error via addEventListener only",
  );
  assert.equal(
    /onload\s*=\s*["']/.test(code),
    false,
    "must not use an inline onload=\"…\" string attribute",
  );

  assert.match(code, /addEventListener\(\s*["']load["']/);
  assert.match(code, /addEventListener\(\s*["']error["']/);
});

// --- Hide until ready; fail closed; late-load recovery -----------------------

test("globals.css hides Material Symbols until data-icons-ready, with noscript/scripting fallback", () => {
  const css = readRepo("app/globals.css");

  assert.match(
    css,
    /html:not\(\[data-icons-ready=["']true["']\]\)\s+\.material-symbols-outlined\s*\{[^}]*visibility:\s*hidden/,
  );
  assert.match(
    css,
    /@media\s*\(scripting:\s*none\)\s*\{[^}]*\.material-symbols-outlined\s*\{[^}]*visibility:\s*visible/,
  );
});

test("when data-icons-failed, icon-only controls show aria-label as visible text via ::after", () => {
  const css = readRepo("app/globals.css");

  assert.match(
    css,
    /html\[data-icons-failed(?:=["']true["'])?\][^{]*\.icon-only::after\s*\{[^}]*content:\s*attr\(\s*aria-label\s*\)/,
  );
  // Failed path must not reveal ligature glyphs.
  assert.match(
    css,
    /html:not\(\[data-icons-ready=["']true["']\]\)\s+\.material-symbols-outlined\s*\{[^}]*visibility:\s*hidden/,
  );
});

test("Icon ligature spans are decorative (aria-hidden) so names are not exposed to AT", () => {
  const icon = readRepo("components/storefront/icon.tsx");
  assert.match(icon, /aria-hidden=["']true["']/);
  assert.match(icon, /material-symbols-outlined/);
  assert.match(icon, /\{name\}/);
});

test("on stylesheet load, MaterialSymbolsLink sets data-icons-ready and activates media=all", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  const code = withoutComments(link);

  assert.match(code, /data-icons-ready/);
  assert.match(
    code,
    /setAttribute\(\s*(?:ICONS_READY_ATTR|["']data-icons-ready["'])\s*,\s*["']true["']\s*\)/,
  );
  assert.match(code, /addEventListener\(\s*["']load["']/);
  assert.match(code, /useLayoutEffect/);
  assert.match(code, /\.media\s*=\s*["']all["']/);
});

test("failsafe timer starts on mount and error listener is attached so the page never waits forever", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  const code = withoutComments(link);

  const namedTimeouts = [...code.matchAll(/(?:FAILSAFE|FAIL|TIMEOUT|LOAD_FAIL)[A-Z_]*\s*=\s*(\d{3,5})/g)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 2500 && n <= 3500);
  assert.ok(
    namedTimeouts.length >= 1,
    "expected a ~3s (2500–3500ms) FAILSAFE/timeout constant",
  );

  assert.match(code, /useLayoutEffect\(\s*\(\)\s*=>\s*\{/);
  assert.match(
    code,
    /setTimeout\([^,]+,\s*(?:FAILSAFE_MS|FAIL_MS|TIMEOUT_MS|\d{4})\s*\)/,
  );
  assert.match(code, /addEventListener\(\s*["']error["']/);
  assert.match(code, /removeEventListener\(\s*["']error["']/);
  assert.match(code, /addEventListener\(\s*["']load["']/);
  assert.match(code, /removeEventListener\(\s*["']load["']/);
});

test("on stylesheet error, icons stay hidden with data-icons-failed and never reveal ligatures", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  const code = withoutComments(link);

  assert.match(code, /["']data-icons-failed["']/);
  assert.match(
    code,
    /setAttribute\(\s*(?:ICONS_FAILED_ATTR|["']data-icons-failed["'])\s*,\s*["']true["']\s*\)/,
  );
  assert.match(code, /addEventListener\(\s*["']error["']/);

  // Error must not set ready (ligature flash).
  const onErrorAssign = code.match(
    /const onError\s*=\s*\([^)]*\)\s*=>\s*\{([\s\S]*?)\n\s*\};/,
  );
  if (onErrorAssign) {
    assert.equal(
      /ICONS_READY_ATTR|data-icons-ready/.test(onErrorAssign[1]!),
      false,
      "onError handler must not set data-icons-ready",
    );
  }

  // A real error keeps icons hidden for good — load must not recover after error.
  // Expect a permanent/error latch (ref, flag, or early-return gated on error — not on timeout alone).
  const hasPermanentErrorLatch =
    /(?:errorRef|failedFromError|fromError|hardFail|permanent|abortedByError|iconsError|errorLocked|failedPermanently|fatalError)/i.test(
      code,
    ) ||
    (/addEventListener\(\s*["']error["'][\s\S]{0,200}(?:current\s*=\s*true|\.current\s*=\s*true)/.test(
      code,
    ) &&
      /if\s*\([^)]*(?:errorRef|fromError|hardFail|permanent|abortedByError|iconsError|errorLocked)[^)]*\)\s*(?:\{[^}]*return|return)/i.test(
        code,
      ));
  assert.equal(
    hasPermanentErrorLatch,
    true,
    "error path must latch permanently so a later load cannot clear data-icons-failed",
  );
});

test("late load after failsafe timeout clears data-icons-failed, sets data-icons-ready, and shows icons", () => {
  const link = readRepo("components/storefront/material-symbols-link.tsx");
  const code = withoutComments(link);

  // Reveal path clears failed + sets ready (late load after timeout).
  assert.match(
    code,
    /removeAttribute\(\s*(?:ICONS_FAILED_ATTR|["']data-icons-failed["'])\s*\)/,
  );
  assert.match(
    code,
    /setAttribute\(\s*(?:ICONS_READY_ATTR|["']data-icons-ready["'])\s*,\s*["']true["']\s*\)/,
  );

  // Failsafe marks failed (does not reveal).
  assert.match(
    code,
    /setAttribute\(\s*(?:ICONS_FAILED_ATTR|["']data-icons-failed["'])\s*,\s*["']true["']\s*\)/,
  );
  assert.match(
    code,
    /setTimeout\(\s*(?:fail|markIconsFailed)\s*,\s*(?:FAILSAFE_MS|FAIL_MS|TIMEOUT_MS|\d{4})\s*\)/,
  );
  assert.equal(
    /setTimeout\(\s*(?:revealIcons|markIconsFailed)\s*,\s*FAILSAFE_MS/.test(code) &&
      /setTimeout\(\s*revealIcons\s*,\s*FAILSAFE_MS/.test(code),
    false,
    "failsafe timeout must mark failed, not reveal icons",
  );

  // Timeout-failed must not block a subsequent load from revealing.
  // Reject: iconsSettled() includes FAILED and activate/load early-returns on it,
  // with no separate permanent-error latch that would leave timeout recoverable.
  const settledIncludesFailed = /function\s+iconsSettled[\s\S]{0,300}ICONS_FAILED_ATTR/.test(
    code,
  );
  const earlyReturnOnSettled = /if\s*\(\s*iconsSettled\(\)\s*\)\s*\{?[\s\S]{0,40}?return/.test(
    code,
  );
  const hasPermanentErrorLatch =
    /(?:errorRef|failedFromError|fromError|hardFail|permanent|abortedByError|iconsError|errorLocked|failedPermanently|fatalError)/i.test(
      code,
    );
  assert.equal(
    settledIncludesFailed && earlyReturnOnSettled && !hasPermanentErrorLatch,
    false,
    "timeout-failed must remain recoverable on late load (do not early-return activate solely because data-icons-failed is set)",
  );
});

// --- Icon-only controls: accessible name, icon-only class, ≥24px -------------

test("icon-only bag, search, account, menu, and close controls have aria-label, icon-only class where glyphs are the only visible content, and ≥24px hit area", () => {
  const session = readRepo("components/storefront/session-chrome.tsx");
  const chrome = readRepo("components/storefront/site-chrome.tsx");
  const account = readRepo("components/storefront/account-menu.tsx");

  assertIconOnlyControl(extractOpeningTag(session, "Link", /aria-label="Shopping bag"/), {
    label: /aria-label="Shopping bag"/,
  });
  assertIconOnlyControl(
    extractOpeningTag(
      session.slice(session.indexOf("SessionChromeFallback")),
      "Link",
      /aria-label="Shopping bag"/,
    ),
    { label: /aria-label="Shopping bag"/ },
  );
  assertIconOnlyControl(extractOpeningTag(chrome, "Link", /aria-label="Search"/), {
    label: /aria-label="Search"/,
  });
  assertIconOnlyControl(extractOpeningTag(account, "button", /aria-label="Account"/), {
    label: /aria-label="Account"/,
  });

  const menu = extractOpeningTag(chrome, "button", /aria-label=\{openNavMenuLabel\(\)\}/);
  assert.match(menu, /aria-label=\{openNavMenuLabel\(\)\}/);
  assert.equal(hasMinHitArea24(menu), true, `menu hit area: ${menu}`);

  assertIconOnlyControl(extractOpeningTag(chrome, "button", /aria-label=\{closeNavMenuLabel\(\)\}/), {
    label: /aria-label=\{closeNavMenuLabel\(\)\}/,
  });
});

test("wishlist, PDP qty +/-, and grid add are icon-only with aria-label and ≥24px hit area; cart qty +/- keep aria-label and ≥24px", () => {
  const wishlist = readRepo("components/storefront/wishlist-button.tsx");
  const addButton = readRepo("components/storefront/add-button.tsx");
  const grid = readRepo("components/storefront/product-grid.tsx");
  const cart = readRepo("components/storefront/cart-editor.tsx");

  const wishBtn = extractOpeningTag(wishlist, "button", /aria-label=\{label\}/);
  assert.match(wishBtn, /aria-label=\{label\}/);
  assert.match(wishBtn, /className=\{card\}/);
  assert.match(wishlist, /wishlistToggleLabel\(productName, saved\)/);
  assert.match(wishlist, /icon-only[\s\S]*\bh-9 w-9\b/);
  assert.match(wishlist, /icon-only[\s\S]*\bh-14 w-14\b/);

  assertIconOnlyControl(
    extractOpeningTag(addButton, "button", /aria-label=\{cartQtyDecrementLabel/),
    { label: /aria-label=\{cartQtyDecrementLabel/ },
  );
  assertIconOnlyControl(
    extractOpeningTag(addButton, "button", /aria-label=\{cartQtyIncrementLabel/),
    { label: /aria-label=\{cartQtyIncrementLabel/ },
  );
  const gridAdd = extractOpeningTag(grid, "button", /aria-label=\{addToBagLabel\(product\.name\)\}/);
  assert.match(gridAdd, /aria-label=\{addToBagLabel/);
  assert.match(gridAdd, /\bicon-only\b/);
  assert.equal(hasMinHitArea24(gridAdd), true, `grid add hit area: ${gridAdd}`);

  const cartDec = extractOpeningTag(cart, "button", /aria-label=\{cartQtyDecrementLabel/);
  const cartInc = extractOpeningTag(cart, "button", /aria-label=\{cartQtyIncrementLabel/);
  assert.match(cartDec, /aria-label=\{cartQtyDecrementLabel/);
  assert.match(cartInc, /aria-label=\{cartQtyIncrementLabel/);
  assert.equal(hasMinHitArea24(cartDec), true, `cart qty decrement hit area: ${cartDec}`);
  assert.equal(hasMinHitArea24(cartInc), true, `cart qty increment hit area: ${cartInc}`);
});

test("desk icon-bearing controls expose accessible names; Icon glyphs stay aria-hidden", () => {
  const desk = readRepo("app/admin/desk-chrome.tsx");
  const dialog = readRepo("components/admin/formulation-dialog.tsx");
  const icon = readRepo("components/storefront/icon.tsx");

  assert.match(icon, /aria-hidden=["']true["']/);
  assert.match(desk, /aria-label="Desk"/);
  assert.match(desk, /aria-label="Search"/);
  assert.match(desk, /<Icon\b/);
  assert.match(desk, /<Icon name=\{item\.icon\}[\s\S]{0,80}<span>\{item\.label\}<\/span>/);

  assert.match(dialog, /aria-label=\{productRowActionLabel/);
  assert.match(dialog, /aria-label=\{triggerLabel\}/);
});

test("shop pagination prev/next have accessible names", () => {
  const shop = readRepo("app/shop/page.tsx");
  assert.match(shop, /aria-label=\{paginationPreviousLabel/);
  assert.match(shop, /aria-label=\{paginationNextLabel/);
});

// --- Mount with opaque Resource Timing status 0; load reveals icons ---------

const MATERIAL_SYMBOLS_HREF =
  "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block";

type MiniListener = (event: { type: string; target?: unknown }) => void;

class MiniEventTarget {
  _listeners = new Map<string, MiniListener[]>();
  addEventListener(type: string, fn: MiniListener): void {
    const list = this._listeners.get(type) ?? [];
    list.push(fn);
    this._listeners.set(type, list);
  }
  removeEventListener(type: string, fn: MiniListener): void {
    const list = this._listeners.get(type) ?? [];
    this._listeners.set(
      type,
      list.filter((entry) => entry !== fn),
    );
  }
  dispatchEvent(event: { type: string; target?: unknown }): boolean {
    event.target = this;
    for (const fn of this._listeners.get(event.type) ?? []) {
      fn.call(this, event);
    }
    return true;
  }
}

class MiniNode extends MiniEventTarget {
  nodeType: number;
  nodeName: string;
  childNodes: MiniNode[] = [];
  parentNode: MiniNode | null = null;
  ownerDocument: MiniDocument | null = null;
  nodeValue: string | null = null;
  constructor(nodeType: number, nodeName: string) {
    super();
    this.nodeType = nodeType;
    this.nodeName = nodeName;
  }
  appendChild(child: MiniNode): MiniNode {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child: MiniNode): MiniNode {
    this.childNodes = this.childNodes.filter((node) => node !== child);
    child.parentNode = null;
    return child;
  }
  insertBefore(child: MiniNode, ref: MiniNode | null): MiniNode {
    if (!ref) return this.appendChild(child);
    const index = this.childNodes.indexOf(ref);
    child.parentNode = this;
    this.childNodes.splice(index, 0, child);
    return child;
  }
  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[index + 1] ?? null;
  }
  get textContent(): string {
    return this.childNodes
      .map((child) => child.textContent ?? child.nodeValue ?? "")
      .join("");
  }
  set textContent(value: string) {
    this.childNodes = [];
    if (value && this.ownerDocument) {
      this.appendChild(this.ownerDocument.createTextNode(String(value)));
    }
  }
}

class MiniElement extends MiniNode {
  tagName: string;
  localName: string;
  attributes = new Map<string, string>();
  style: Record<string, string> = {};
  namespaceURI = "http://www.w3.org/1999/xhtml";
  media = "";
  href = "";
  rel = "";
  sheet: object | null = null;
  constructor(tag: string, ownerDocument: MiniDocument) {
    super(1, tag.toUpperCase());
    this.tagName = tag.toUpperCase();
    this.localName = tag.toLowerCase();
    this.ownerDocument = ownerDocument;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === "media") this.media = String(value);
    if (name === "href") this.href = String(value);
    if (name === "rel") this.rel = String(value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.has(name) ? (this.attributes.get(name) ?? null) : null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  getAttributeNames(): string[] {
    return [...this.attributes.keys()];
  }
  get children(): MiniElement[] {
    return this.childNodes.filter((node): node is MiniElement => node.nodeType === 1);
  }
}

class MiniDocument {
  nodeType = 9;
  documentElement: MiniElement;
  head: MiniElement;
  body: MiniElement;
  defaultView: Record<string, unknown> | null = null;
  fonts = {
    load: async () => [],
  };
  constructor() {
    this.documentElement = new MiniElement("html", this);
    this.head = new MiniElement("head", this);
    this.body = new MiniElement("body", this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
  }
  createElement(tag: string): MiniElement {
    return new MiniElement(tag, this);
  }
  createElementNS(_ns: string, tag: string): MiniElement {
    return this.createElement(tag);
  }
  createTextNode(text: string): MiniNode {
    const node = new MiniNode(3, "#text");
    node.nodeValue = String(text);
    node.ownerDocument = this;
    return node;
  }
  createComment(text: string): MiniNode {
    const node = new MiniNode(8, "#comment");
    node.nodeValue = String(text);
    node.ownerDocument = this;
    return node;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  getElementById(): null {
    return null;
  }
  querySelector(): null {
    return null;
  }
}

class MiniEvent {
  type: string;
  target: unknown = null;
  constructor(type: string) {
    this.type = type;
  }
}

function defineGlobal(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  });
}

async function loadMaterialSymbolsLink(): Promise<{
  MaterialSymbolsLink: () => unknown;
}> {
  const require = createRequire(join(repoRoot, "package.json"));
  const ts = require("typescript") as typeof import("typescript");
  const source = readRepo("components/storefront/material-symbols-link.tsx");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: "material-symbols-link.tsx",
  });
  const reactUrl = pathToFileURL(require.resolve("react")).href;
  const jsxUrl = pathToFileURL(require.resolve("react/jsx-runtime")).href;
  const rewritten = transpiled.outputText
    .replaceAll('from "react"', `from ${JSON.stringify(reactUrl)}`)
    .replaceAll("from 'react'", `from ${JSON.stringify(reactUrl)}`)
    .replaceAll('from "react/jsx-runtime"', `from ${JSON.stringify(jsxUrl)}`)
    .replaceAll("from 'react/jsx-runtime'", `from ${JSON.stringify(jsxUrl)}`);
  const dir = mkdtempSync(join(tmpdir(), "material-symbols-link-"));
  const file = join(dir, "material-symbols-link.mjs");
  writeFileSync(file, rewritten);
  return import(pathToFileURL(file).href) as Promise<{
    MaterialSymbolsLink: () => unknown;
  }>;
}

function findLink(root: MiniNode): MiniElement | null {
  if (root instanceof MiniElement && root.tagName === "LINK") return root;
  for (const child of root.childNodes) {
    const found = findLink(child);
    if (found) return found;
  }
  return null;
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs: number,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await new Promise((resolveWait) => setTimeout(resolveWait, 10));
  }
  return predicate();
}

test("opaque Google Fonts resource timing status 0 does not mark icons failed on mount; load reveals icons", async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: globalThis.navigator,
    HTMLElement: globalThis.HTMLElement,
    HTMLIFrameElement: (globalThis as { HTMLIFrameElement?: unknown }).HTMLIFrameElement,
    Node: globalThis.Node,
    performance: globalThis.performance,
    Event: globalThis.Event,
  };

  const document = new MiniDocument();
  const windowObj = {
    document,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    HTMLIFrameElement: function HTMLIFrameElement() {},
    HTMLElement: MiniElement,
    Node: MiniNode,
    Event: MiniEvent,
    navigator: { userAgent: "node-feature-test" },
  };
  document.defaultView = windowObj;

  const opaqueSuccessTiming = [
    {
      name: MATERIAL_SYMBOLS_HREF,
      entryType: "resource",
      responseStatus: 0,
    },
  ];
  const performanceStub = {
    getEntriesByName(name: string) {
      return opaqueSuccessTiming.filter(
        (entry) => entry.name === name || name === MATERIAL_SYMBOLS_HREF,
      );
    },
  };

  defineGlobal("window", windowObj);
  defineGlobal("document", document);
  defineGlobal("navigator", windowObj.navigator);
  defineGlobal("HTMLElement", MiniElement);
  defineGlobal("HTMLIFrameElement", windowObj.HTMLIFrameElement);
  defineGlobal("Node", MiniNode);
  defineGlobal("performance", performanceStub);
  defineGlobal("Event", MiniEvent);

  const require = createRequire(join(repoRoot, "package.json"));
  const React = (await import(pathToFileURL(require.resolve("react")).href)) as {
    createElement: (type: unknown) => unknown;
  };
  const { createRoot } = (await import(
    pathToFileURL(require.resolve("react-dom/client")).href
  )) as {
    createRoot: (container: MiniElement) => {
      render: (element: unknown) => void;
      unmount: () => void;
    };
  };
  const { MaterialSymbolsLink } = await loadMaterialSymbolsLink();

  const root = createRoot(document.body);
  try {
    root.render(React.createElement(MaterialSymbolsLink));
    await waitFor(() => findLink(document.body) !== null, 500);

    const html = document.documentElement;
    assert.equal(
      html.getAttribute("data-icons-failed"),
      null,
      "mount with a Google Fonts resource-timing responseStatus 0 must not set data-icons-failed",
    );

    const link = findLink(document.body);
    assert.ok(link, "MaterialSymbolsLink must render the stylesheet link");
    assert.equal(link.sheet, null, "sheet is not ready yet on this mount");
    link.dispatchEvent(new MiniEvent("load"));

    const revealed = await waitFor(
      () => html.getAttribute("data-icons-ready") === "true",
      2500,
    );
    assert.equal(
      revealed,
      true,
      "after the stylesheet load event, icons must show via data-icons-ready",
    );
    assert.equal(
      html.getAttribute("data-icons-failed"),
      null,
      "after a successful load, the failed flag must be absent",
    );
  } finally {
    root.unmount();
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    defineGlobal("window", previous.window);
    defineGlobal("document", previous.document);
    defineGlobal("navigator", previous.navigator);
    defineGlobal("HTMLElement", previous.HTMLElement);
    defineGlobal("HTMLIFrameElement", previous.HTMLIFrameElement);
    defineGlobal("Node", previous.Node);
    defineGlobal("performance", previous.performance);
    defineGlobal("Event", previous.Event);
  }
});
