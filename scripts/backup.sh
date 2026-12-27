#!/usr/bin/env bash
# Saves the database and every photo into a new folder. The website keeps running.
# Run on the server: bash scripts/backup.sh /path/to/backups
set -euo pipefail
umask 077 # backups hold everyone's personal details
[ $# = 1 ] || { echo "Say where to put backups, such as: bash scripts/backup.sh /var/backups/vanshavali"; exit 1; }
prod="$(dirname "$0")/prod.sh"
folder="$1/vanshavali-$(date -u +%Y%m%d-%H%M%S)"
part="$folder.unfinished"
mkdir -p "$part"
# Database first: every photo it mentions is already on disk.
bash "$prod" exec -T mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD exec mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF "$MYSQL_DATABASE"' | gzip > "$part/database.sql.gz"
gzip -dc "$part/database.sql.gz" | tail -1 | grep -q 'Dump completed' || { echo "The database copy is incomplete."; exit 1; }
bash "$prod" exec -T backend tar -C /photos -cf - . > "$part/photos.tar"
(cd "$part" && sha256sum database.sql.gz photos.tar > checksums)
mv "$part" "$folder"
echo "Saved $folder"
