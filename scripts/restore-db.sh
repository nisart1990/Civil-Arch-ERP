#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL Restore Script
# Usage: ./scripts/restore-db.sh <encrypted_backup_file.sql.gz.enc>

ENC_FILE="${1:-}"
if [[ -z "${ENC_FILE}" || ! -f "${ENC_FILE}" ]]; then
  echo "Usage: $0 <path-to-backup.sql.gz.enc>"
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" || -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: DATABASE_URL and BACKUP_ENCRYPTION_KEY must be set."
  exit 1
fi

openssl enc -d -aes-256-cbc -pbkdf2 -in "${ENC_FILE}" -pass env:BACKUP_ENCRYPTION_KEY | gunzip | psql "${DATABASE_URL}"
echo "Restore completed from ${ENC_FILE}"
