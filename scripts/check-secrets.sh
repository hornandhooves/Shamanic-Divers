#!/usr/bin/env bash
# Fails when a tracked file looks like it holds a secret. Runs in CI; safe to run locally.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
status=0

# 1. Environment files must never be tracked (only .env.example is allowed).
tracked_env=$(git ls-files | grep -E '(^|/)\.env' | grep -vE '\.env\.example$' || true)
if [ -n "$tracked_env" ]; then
  echo "Tracked environment files:"; echo "$tracked_env"; status=1
fi

# 2. Key-shaped strings in tracked text files (this script excluded).
patterns='sk_live_[0-9A-Za-z]{10,}|sk_test_[0-9A-Za-z]{10,}|whsec_[0-9A-Za-z]{10,}|re_[0-9A-Za-z]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(ql)?://[^:@/ ]+:[^@/ ]{6,}@|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}'
hits=$(git grep -nIE "$patterns" -- . ':!scripts/check-secrets.sh' ':!pnpm-lock.yaml' ':!tests/security/*' | grep -vE '@(127\.0\.0\.1|localhost)[:/]' || true)
if [ -n "$hits" ]; then
  echo "Possible secrets found:"; echo "$hits" | sed -E 's/(.{80}).*/\1.../'; status=1
fi

[ "$status" -eq 0 ] && echo "No secrets detected."
exit "$status"
