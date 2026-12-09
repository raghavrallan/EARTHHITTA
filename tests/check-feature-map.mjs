// Reads docs/features/FEATURE_MAP.md.
// Each feature is a fenced block tagged `feature` with five lines:
// id, status, code, test, assertion.
// The same format is documented in .cursor/skills/feature-tests/SKILL.md.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mapPath = resolve(root, "docs", "features", "FEATURE_MAP.md");
const errors = [];
const statuses = new Set(["built", "tested", "partial", "external"]);
const fields = ["id", "status", "code", "test", "assertion"];
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function repoRelative(abs) {
  return relative(root, abs).split(sep).join("/");
}

function fileInRepo(relPath) {
  const normalized = relPath.replaceAll("\\", "/").trim();
  if (!normalized || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    return false;
  }
  if (normalized.split("/").includes("..")) {
    return false;
  }
  const abs = resolve(root, normalized);
  return existsSync(abs) && statSync(abs).isFile();
}

if (!existsSync(mapPath)) {
  errors.push("docs/features/FEATURE_MAP.md is missing.");
}

const text = existsSync(mapPath) ? readFileSync(mapPath, "utf8") : "";
const blocks = [...text.matchAll(/```feature\r?\n([\s\S]*?)```/g)];
if (existsSync(mapPath) && blocks.length === 0) {
  errors.push("docs/features/FEATURE_MAP.md has no feature blocks.");
}

const features = [];
const seen = new Set();

for (const [index, block] of blocks.entries()) {
  const lines = block[1]
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const label = `Feature block ${index + 1}`;
  if (lines.length !== fields.length) {
    errors.push(`${label} must have id, status, code, test, and assertion.`);
    continue;
  }

  const parsed = {};
  let shapeOk = true;
  for (let i = 0; i < fields.length; i += 1) {
    const cut = lines[i].indexOf(":");
    const key = cut === -1 ? "" : lines[i].slice(0, cut).trim();
    if (key !== fields[i]) {
      errors.push(`${label} line ${i + 1} must be ${fields[i]}.`);
      shapeOk = false;
      break;
    }
    parsed[key] = lines[i].slice(cut + 1).trim();
  }
  if (!shapeOk) continue;

  const { id, status, assertion } = parsed;
  if (!idPattern.test(id)) {
    errors.push(`Feature id ${id || "(empty)"} is not kebab-case.`);
  }
  if (seen.has(id)) {
    errors.push(`Feature id ${id} is duplicated.`);
  }
  seen.add(id);

  if (!statuses.has(status)) {
    errors.push(`Feature ${id} has status ${status || "(empty)"}. Use built, tested, partial, or external.`);
  }
  if (!assertion) {
    errors.push(`Feature ${id} has no assertion.`);
  }

  const codePaths = parsed.code
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (codePaths.length === 0) {
    errors.push(`Feature ${id} lists no code path.`);
  }
  for (const codePath of codePaths) {
    if (!fileInRepo(codePath)) {
      errors.push(`Feature ${id} code path does not exist: ${codePath}`);
    }
  }

  const testPath = parsed.test;
  if (status === "tested" && !testPath) {
    errors.push(`Feature ${id} is tested but names no test file.`);
  }
  if (testPath && status !== "tested") {
    errors.push(`Feature ${id} names a test file but its status is ${status}.`);
  }
  if (testPath && !fileInRepo(testPath)) {
    errors.push(
      status === "tested"
        ? `Feature ${id} is tested but the test file does not exist: ${testPath}`
        : `Feature ${id} names a missing test file: ${testPath}`,
    );
  }

  features.push({ id, testPath });
}

const byId = new Map(features.map((feature) => [feature.id, feature]));
const featuresDir = resolve(root, "tests", "features");

function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      walk(abs);
    } else {
      checkTestFile(abs);
    }
  }
}

function checkTestFile(abs) {
  const rel = repoRelative(abs);
  const first = (readFileSync(abs, "utf8").split(/\r?\n/, 1)[0] ?? "").replace(/^\uFEFF/, "").trim();
  const named = first.match(/^\/\/ feature:\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*$/);
  if (!named) {
    if (rel.endsWith(".test.ts")) {
      errors.push(`${rel} must start with a // feature: <id> comment.`);
    }
    return;
  }

  const id = named[1];
  const feature = byId.get(id);
  if (!feature) {
    errors.push(`${rel} names unknown feature id ${id}.`);
    return;
  }
  if (feature.testPath !== rel) {
    errors.push(`${rel} names ${id}, but the map test path is ${feature.testPath || "(empty)"}.`);
  }
}

if (!existsSync(featuresDir)) {
  errors.push("tests/features is missing.");
} else {
  walk(featuresDir);
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error);
  }
  process.exit(1);
}

console.log("feature map checks passed");
