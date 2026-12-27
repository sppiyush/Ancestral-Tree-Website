#!/usr/bin/env bash
# Starts everything for development. Run inside WSL. Ctrl+C stops the API and website.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Copy .env.example to .env and fill it in first."; exit 1; }
[ -d frontend/node_modules ] || (cd frontend && npm install)
docker compose up -d --wait
trap 'trap - EXIT; kill 0' EXIT INT TERM
(cd backend && ./mvnw -q spring-boot:run -Dmaven.test.skip=true -Dspring-boot.run.profiles=dev) &
(cd frontend && npx ng serve) &
echo "Website: http://localhost:4200   Email inbox: http://localhost:8025"
wait -n
