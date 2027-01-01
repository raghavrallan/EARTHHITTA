// feature: vercel-region
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const vercelJsonPath = join(repoRoot, "vercel.json");

test("vercel.json pins serverless functions to bom1 (Mumbai)", () => {
  const config = JSON.parse(readFileSync(vercelJsonPath, "utf8")) as {
    regions?: string[];
  };
  assert.deepEqual(config.regions, ["bom1"]);
});
