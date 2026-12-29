#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-/opt/cursor/artifacts/solo-ai-radar-source.zip}"
mkdir -p "$(dirname "$OUT")"
cd "$ROOT"
rm -f "$OUT"
zip -r "$OUT" . \
  -x "node_modules/*" \
  -x ".git/*" \
  -x ".next/*" \
  -x "dist/*" \
  -x ".pglite/*" \
  -x "*.log" \
  -x "tsconfig.tsbuildinfo" \
  -x "*.tsbuildinfo" \
  -x "data/radar.sqlite" \
  -x "data/radar.sqlite-*" \
  -x "data/*.sqlite" \
  -x "data/*.sqlite-*" \
  -x "data/backups/*"
echo "wrote $OUT"
