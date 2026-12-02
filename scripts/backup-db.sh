#!/usr/bin/env bash
set -euo pipefail

# Automated Encrypted PostgreSQL Backup Script
# Requires: DATABASE_URL, BACKUP_ENCRYPTION_KEY, BACKUP_DIR (default: ./backups)

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
RAW_FILE="${BACKUP_DIR}/civil_arch_erp_${TIMESTAMP}.sql.gz"
ENC_FILE="${RAW_FILE}.enc"

mkdir -p "${BACKUP_DIR}"

if [[ -z "${DATABASE_URL:-}" || -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: DATABASE_URL and BACKUP_ENCRYPTION_KEY must be set."
  exit 1
fi

pg_dump "${DATABASE_URL}" --no-owner --no-acl | gzip > "${RAW_FILE}"
openssl enc -aes-256-cbc -salt -pbkdf2 -in "${RAW_FILE}" -out "${ENC_FILE}" -pass env:BACKUP_ENCRYPTION_KEY
rm -f "${RAW_FILE}"

# Retain 30 days locally
find "${BACKUP_DIR}" -name "*.enc" -mtime +30 -delete
echo "Backup created and encrypted: ${ENC_FILE}"
