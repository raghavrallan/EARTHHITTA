#!/usr/bin/env bash
# Vercel Ignored Build Step: exit 0 = skip the build, exit 1 = build.
# Skip preview builds that only touch docs/**, **/*.md, or tests/** since the
# last successfully deployed commit on this branch (VERCEL_GIT_PREVIOUS_SHA).
# Always build production. Fail open (build) when the previous SHA is unset
# or missing from the shallow clone — never fall back to HEAD^.

set -euo pipefail

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "VERCEL_ENV=production: building."
  exit 1
fi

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
