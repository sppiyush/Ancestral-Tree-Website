#!/usr/bin/env bash
# Replaces the website's whole database and all photos with a backup.
# Run on the server: bash scripts/restore.sh /path/to/backups/vanshavali-20270101-020000
set -euo pipefail
prod="$(dirname "$0")/prod.sh"
[ $# = 1 ] && [ -f "$1/checksums" ] || { echo "Say which backup folder to restore."; exit 1; }
(cd "$1" && sha256sum --quiet -c checksums)
echo "This replaces everything on the website now with $1."
read -rp 'Type "restore" to go on: ' answer
[ "$answer" = restore ] || { echo "Nothing was changed."; exit 1; }
bash "$prod" up -d --wait mysql < /dev/null
bash "$prod" stop web backend < /dev/null
bash "$prod" exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot -e "DROP DATABASE IF EXISTS $MYSQL_DATABASE; CREATE DATABASE $MYSQL_DATABASE"' < /dev/null
gzip -dc "$1/database.sql.gz" | bash "$prod" exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysql -uroot "$MYSQL_DATABASE"'
bash "$prod" run --rm --no-deps -T backend sh -c 'find /photos -mindepth 1 -delete && tar -C /photos -xf -' < "$1/photos.tar"
bash "$prod" up -d --wait < /dev/null
echo "Restored."
