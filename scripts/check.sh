#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export UV_CACHE_DIR="$PWD/.cache/uv"
export UV_PYTHON_DOWNLOADS=never
export npm_config_cache="$PWD/.cache/npm"
export EXPO_HOME="$PWD/.cache/expo"
export EXPO_NO_TELEMETRY=1
export TMPDIR="$PWD/.cache/tmp"
mkdir -p "$TMPDIR"
(
  cd backend
  uv run --locked ruff check asha tests migrations
  uv run --locked ruff format --check asha tests migrations
  uv run --locked python -m pytest -q
)
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile test
npm --prefix mobile run format:check
(
  cd mobile
  node_modules/.bin/expo install --check
  node_modules/.bin/expo export --platform android --output-dir dist
)
npm --prefix web run format:check
npm --prefix web run build
