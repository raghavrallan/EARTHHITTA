#!/usr/bin/env bash
# Vercel Ignored Build Step: exit 0 = skip the build, exit 1 = build.
# Skip preview builds that only touch docs/**, *.md, or tests/**.
# Always build production. Fail open (build) when HEAD^ is unavailable.

set -euo pipefail

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "VERCEL_ENV=production: building."
  exit 1
fi

if ! git rev-parse --verify --quiet HEAD^ >/dev/null; then
  echo "HEAD^ missing (shallow clone or first commit): building."
  exit 1
fi

# Exit 0 from git diff --quiet means no matching changes → skip.
# Pathspecs exclude docs, markdown, and tests so only those paths do not force a build.
if git diff --quiet HEAD^ HEAD -- . ':(exclude)docs/**' ':(exclude)*.md' ':(exclude)**/*.md' ':(exclude)tests/**'; then
  echo "Only docs/**, *.md, and/or tests/** changed: skipping build."
  exit 0
fi

echo "Non-docs/tests changes detected: building."
exit 1
