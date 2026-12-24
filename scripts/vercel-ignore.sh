#!/usr/bin/env bash
# Vercel Ignored Build Step: exit 0 = skip the build, exit 1 = build.
#
# Branch allowlist (preview): only main, shop-on-supabase, and release/*
# continue. Other branches (dev/*, tests/*, docs/*, cursor/*, PR feature
# branches, etc.) skip — GitHub Actions already runs Lint, Type Check, Build,
# Feature Tests, Migration Tests, and Database Tests on those PRs.
#
# On allowlisted preview branches, skip builds that only touch docs/**,
# **/*.md, or tests/** since the last successfully deployed commit on this
# branch (VERCEL_GIT_PREVIOUS_SHA). Always build production. Fail open (build)
# when VERCEL_GIT_COMMIT_REF is empty/unset, or when the previous SHA is unset
# or missing from the shallow clone — never fall back to HEAD^.

set -euo pipefail

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "VERCEL_ENV=production: building."
  exit 1
fi

ref="${VERCEL_GIT_COMMIT_REF:-}"
if [ -z "$ref" ]; then
  echo "VERCEL_GIT_COMMIT_REF unset: building."
  exit 1
fi

case "$ref" in
  main|shop-on-supabase|release/*) ;;
  *)
    echo "Branch '${ref}' is outside the Vercel allowlist (main, shop-on-supabase, release/*): skipping build (CI covers PR branches)."
    exit 0
    ;;
esac

prev="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$prev" ]; then
  echo "VERCEL_GIT_PREVIOUS_SHA unset: building."
  exit 1
fi

if ! git cat-file -e "${prev}^{commit}" 2>/dev/null; then
  echo "VERCEL_GIT_PREVIOUS_SHA ${prev} not in clone: building."
  exit 1
fi

# Exit 0 from git diff --quiet means no matching changes → skip.
# Pathspecs exclude docs, markdown, and tests so only those paths do not force a build.
# ':(exclude,glob)**/*.md' needs glob magic so root README.md and nested .md both match.
if git diff --quiet "$prev" HEAD -- . ':(exclude)docs/**' ':(exclude,glob)**/*.md' ':(exclude)tests/**'; then
  echo "Only docs/**, **/*.md, and/or tests/** changed since ${prev}: skipping build."
  exit 0
fi

echo "Non-docs/tests changes since ${prev}: building."
exit 1
