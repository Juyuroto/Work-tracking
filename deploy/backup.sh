#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "$0")"

BACKUP_DIR="${BACKUP_DIR:-/var/lib/worktracking-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/worktracking-$(date +%Y%m%d-%H%M%S).dump"
trap 'rm -f "$out.tmp"' EXIT

docker compose -f compose.yml --env-file .env exec -T postgres \
  pg_dump -Fc -U worktracking -d worktracking > "$out.tmp"
mv "$out.tmp" "$out"

find "$BACKUP_DIR" -maxdepth 1 -type f -name 'worktracking-*.dump' -mtime +"$RETENTION_DAYS" -delete
