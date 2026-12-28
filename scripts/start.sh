#!/usr/bin/env bash
# Starts everything for development. Run inside WSL. Ctrl+C stops the API and website.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Copy .env.example to .env and fill it in first."; exit 1; }
# A setting from .env, without spaces: Google shows app passwords in groups of four letters.
setting() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- | tr -d ' \r"' || true; }
profiles=dev
inbox="Email inbox: http://localhost:8025"
if [ "${GMAIL:-$(setting GMAIL)}" = on ]; then
  export GMAIL_ADDRESS="${GMAIL_ADDRESS:-$(setting GMAIL_ADDRESS)}" GMAIL_APP_PASSWORD="${GMAIL_APP_PASSWORD:-$(setting GMAIL_APP_PASSWORD)}"
  GMAIL_APP_PASSWORD="${GMAIL_APP_PASSWORD// /}"
  [[ "$GMAIL_ADDRESS" == *@* ]] || { echo "GMAIL is on, but GMAIL_ADDRESS in .env is not an email address."; exit 1; }
  [ ${#GMAIL_APP_PASSWORD} = 16 ] || { echo "GMAIL is on, but GMAIL_APP_PASSWORD in .env is not a 16-letter app password from Google."; exit 1; }
  profiles=dev,gmail
  inbox="REAL emails are sent through Gmail"
fi
[ -d frontend/node_modules ] || (cd frontend && npm install)
docker compose up -d --wait
trap 'trap - EXIT INT TERM; kill 0' EXIT INT TERM
(cd backend && ./mvnw -q spring-boot:run -Dmaven.test.skip=true -Dspring-boot.run.profiles="$profiles") &
(cd frontend && npx ng serve) &
echo "Website: http://localhost:4200   $inbox"
wait -n
