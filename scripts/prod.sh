#!/usr/bin/env bash
# Runs docker compose for the real website, such as: bash scripts/prod.sh up -d --build
set -euo pipefail
cd "$(dirname "$0")/.."
exec docker compose -f compose.prod.yaml --env-file "${ENV_FILE:-.env.production}" "$@"
