---
name: feature-tests
description: Maps each Earthhitta feature to its code and a test. Use when a change adds or edits a feature, when writing or updating a test, when reading a pull request diff, or when checking coverage.
---

# Feature tests

Read `docs/features/FEATURE_MAP.md` before changing a feature. `docs/audit/FEATURE_AUDIT.md` is the dated December 2026 browser record. Do not copy it into the map, and do not invent coverage in either file. The living list is the map.

## Procedure

1. Read the map.
2. Look at `git diff`, or at the pull request diff. Classify only the files in that diff.
3. Update only the matching map blocks.
4. Write or update the test.
5. Run `pnpm test:features`.

## How to classify a changed file

- **New feature.** No id owns these paths. The change adds a route, an action, or a function. Add one block. Do not mark it `tested` until a test file exists.
- **Existing feature.** The paths already belong to an id. Change that block and its test. Leave the other blocks alone. A path may sit on more than one id. Update only the ids whose behavior this diff changes.
- **Bugfix.** Treat it as an existing feature. The test must encode the corrected behavior, so the old behavior would fail the assertion.
- **Refactor.** Behavior stays the same. Do not change assertions. Paths in the map can move when files move.
- **Docs only.** Do not change tests. Update the map only when the doc change is the map itself.

Trust the code when the map disagrees, and correct the map.

Do not invent a feature that has no route, action, or function.

Do not put passwords, API keys, or database URLs in a test or in the map.

Do not mark Razorpay or Shiprocket `tested` while their keys are unset. Those blocks stay `external`.

A feature is `tested` only when the test file on its block exists. Otherwise the status is `built`, `partial`, or `external`. `partial` means the route or action is in the app and part of the behavior is still missing. `built` means the behavior is in the app and no feature test covers it yet.

## Map format

`tests/check-feature-map.mjs` reads every fenced block tagged `feature` in `docs/features/FEATURE_MAP.md`. One block per feature. Blank lines inside a block are ignored. The remaining lines are these five fields, in this order. Split each line on the first colon:

```feature
id: money-inr
status: tested
code: lib/money.ts
test: tests/features/money-inr.test.ts
assertion: formatMoney prints rupees from paise.
```

- `id` is unique kebab-case: lowercase letters, digits, and single hyphens.
- `status` is `built`, `tested`, `partial`, or `external`.
- `code` is a comma-separated list of repo-relative files. Use forward slashes. Each file must exist. At least one path is required.
- `test` is empty, or one repo-relative file. `tested` requires that file. A filled-in test path requires `tested`. `tests/commerce.mjs` can be the test for more than one id. It is not under `tests/features/`, so it has no feature comment.
- `assertion` is one sentence on that line.

The checker fails when:

- an id is duplicated
- a `tested` block names a missing file, or names no file
- a test path is set and the status is not `tested`
- a listed code path does not exist
- a file in `tests/features/` names an unknown id
- a `tests/features/*.test.ts` file does not start with `// feature: <id>`
- that id's `test` path is not this file
- a block is missing one of the five fields, or the status is not one of the four values

## Feature tests

The first line of a file in `tests/features/` is a comment with the feature id:

```
// feature: money-inr
```

Import the module with a relative `.ts` path so Node can strip the types. `pnpm test:features` runs `node --experimental-strip-types --test` on `tests/features/*.test.ts`, then runs `node tests/check-feature-map.mjs`.
