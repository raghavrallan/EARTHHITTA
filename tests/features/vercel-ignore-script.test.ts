// feature: vercel-ignore-script
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, test } from "node:test";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const scriptPath = join(repoRoot, "scripts", "vercel-ignore.sh");
const vercelJsonPath = join(repoRoot, "vercel.json");

/** Vercel ignoreCommand: exit 0 = skip build, exit 1 = build. */
const SKIP = 0;
const BUILD = 1;

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function gitEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: process.env.HOME ?? tmpdir(),
    NODE_ENV: process.env.NODE_ENV ?? "test",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Vercel Ignore Test",
    GIT_AUTHOR_EMAIL: "vercel-ignore-test@example.com",
    GIT_COMMITTER_NAME: "Vercel Ignore Test",
    GIT_COMMITTER_EMAIL: "vercel-ignore-test@example.com",
  };
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: gitEnv(),
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed (${result.status}): ${result.stderr || result.stdout}`,
    );
  }
  return (result.stdout || "").trim();
}

function writeRel(cwd: string, relPath: string, contents: string): void {
  const abs = join(cwd, relPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, contents, "utf8");
}

function createThrowawayRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "vercel-ignore-"));
  tempDirs.push(dir);
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "commit.gpgsign", "false"]);
  writeRel(dir, "app/page.tsx", "export default function Page() { return null; }\n");
  writeRel(dir, "docs/guide.md", "# Guide\n");
  writeRel(dir, "tests/sample.test.ts", "test('sample', () => {});\n");
  writeRel(dir, "README.md", "# Root\n");
  git(dir, ["add", "."]);
  git(dir, ["commit", "-m", "baseline"]);
  return dir;
}

function headSha(cwd: string): string {
  return git(cwd, ["rev-parse", "HEAD"]);
}

function commitChange(cwd: string, relPath: string, contents: string, message: string): string {
  writeRel(cwd, relPath, contents);
  git(cwd, ["add", "--", relPath]);
  git(cwd, ["commit", "-m", message]);
  return headSha(cwd);
}

function runIgnore(
  cwd: string,
  env: {
    VERCEL_GIT_PREVIOUS_SHA?: string;
    VERCEL_ENV?: string;
    VERCEL_GIT_COMMIT_REF?: string;
  },
): { code: number | null; stdout: string; stderr: string } {
  const cleanEnv: NodeJS.ProcessEnv = {
    ...gitEnv(),
  };
  if (env.VERCEL_GIT_PREVIOUS_SHA !== undefined) {
    cleanEnv.VERCEL_GIT_PREVIOUS_SHA = env.VERCEL_GIT_PREVIOUS_SHA;
  }
  if (env.VERCEL_ENV !== undefined) {
    cleanEnv.VERCEL_ENV = env.VERCEL_ENV;
  }
  if (env.VERCEL_GIT_COMMIT_REF !== undefined) {
    cleanEnv.VERCEL_GIT_COMMIT_REF = env.VERCEL_GIT_COMMIT_REF;
  }
  const result = spawnSync("bash", [scriptPath], {
    cwd,
    encoding: "utf8",
    env: cleanEnv,
  });
  return {
    code: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

/** Allowlisted preview branch so existing SHA/docs checks still run. */
const ALLOWED_REF = "shop-on-supabase";

test("vercel.json gates deployments with git.deploymentEnabled allowlist", () => {
  const config = JSON.parse(readFileSync(vercelJsonPath, "utf8")) as {
    git?: { deploymentEnabled?: Record<string, boolean> };
    ignoreCommand?: string;
  };
  assert.deepEqual(config.git?.deploymentEnabled, {
    "*": false,
    "**/*": false,
    main: true,
    "shop-on-supabase": true,
    "release/*": true,
  });
  assert.equal(config.ignoreCommand, "bash scripts/vercel-ignore.sh");
});

test("docs-only range (only .md under docs/) skips the build", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "docs/guide.md", "# Guide updated\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, SKIP);
});

test("tests-only range skips the build", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "tests/sample.test.ts", "test('updated', () => {});\n", "tests only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, SKIP);
});

test("root README.md-only change skips the build", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "README.md", "# Root updated\n", "readme only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, SKIP);
});

test("app change builds", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "app/page.tsx", "export default function Page() { return 1; }\n", "app change");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("mixed docs + app builds", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  writeRel(cwd, "docs/guide.md", "# Guide mixed\n");
  writeRel(cwd, "app/page.tsx", "export default function Page() { return 2; }\n");
  git(cwd, ["add", "--", "docs/guide.md", "app/page.tsx"]);
  git(cwd, ["commit", "-m", "mixed docs and app"]);
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("multi-commit range with app then docs-only tip builds", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "app/page.tsx", "export default function Page() { return 3; }\n", "app in range");
  commitChange(cwd, "docs/guide.md", "# Guide tip\n", "docs tip");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("VERCEL_GIT_PREVIOUS_SHA unset builds", () => {
  const cwd = createThrowawayRepo();
  commitChange(cwd, "docs/guide.md", "# Guide unset prev\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("VERCEL_GIT_PREVIOUS_SHA empty builds", () => {
  const cwd = createThrowawayRepo();
  commitChange(cwd, "docs/guide.md", "# Guide empty prev\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: "",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("VERCEL_GIT_PREVIOUS_SHA unknown sha builds", () => {
  const cwd = createThrowawayRepo();
  commitChange(cwd, "docs/guide.md", "# Guide unknown prev\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: ALLOWED_REF,
  });
  assert.equal(code, BUILD);
});

test("production env always builds even for docs-only", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "docs/guide.md", "# Guide production\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "production",
  });
  assert.equal(code, BUILD);
});

test("non-allowlisted preview branch skips even with app changes", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "app/page.tsx", "export default function Page() { return 9; }\n", "app change");
  const { code, stdout } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "dev/test-branch",
  });
  assert.equal(code, SKIP);
  assert.match(stdout, /outside the Vercel allowlist/);
});

test("cursor feature branch skips preview build", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "app/page.tsx", "export default function Page() { return 10; }\n", "app change");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "cursor/feature-branch",
  });
  assert.equal(code, SKIP);
});

test("release/* preview branch continues to SHA check and builds on app change", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "app/page.tsx", "export default function Page() { return 11; }\n", "app change");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "release/1.2.3",
  });
  assert.equal(code, BUILD);
});

test("main preview branch continues to docs/tests skip", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "docs/guide.md", "# Guide main\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "main",
  });
  assert.equal(code, SKIP);
});

test("VERCEL_GIT_COMMIT_REF unset builds (fail open)", () => {
  const cwd = createThrowawayRepo();
  const prev = headSha(cwd);
  commitChange(cwd, "docs/guide.md", "# Guide no ref\n", "docs only");
  const { code } = runIgnore(cwd, {
    VERCEL_GIT_PREVIOUS_SHA: prev,
    VERCEL_ENV: "preview",
  });
  assert.equal(code, BUILD);
});
