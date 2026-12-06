#!/usr/bin/env bash
# NIS-IAMS Encrypted MySQL 8.4 Backup Script
# Usage: ./infrastructure/scripts/backup-mysql.sh [output_dir]
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_CONTAINER="${DB_CONTAINER:-nis-iams-mysql}"
DB_NAME="${MYSQL_DATABASE:-nis_iams}"
DB_USER="${MYSQL_USER:-nis_iams_app}"
DB_PASS="${MYSQL_PASSWORD:-NisApp@2026!Dev}"
BACKUP_ENC_KEY="${BACKUP_ENCRYPTION_KEY:-NisBackupKey@2026!ChangeInProd}"

mkdir -p "${BACKUP_DIR}"
RAW_SQL="${BACKUP_DIR}/nis_iams_${TIMESTAMP}.sql"
ENC_FILE="${BACKUP_DIR}/nis_iams_${TIMESTAMP}.sql.gz.enc"
CHECKSUM_FILE="${ENC_FILE}.sha256"

echo "[$(date -u +%FT%TZ)] Starting consistent InnoDB backup of ${DB_NAME}..."
docker exec -e "MYSQL_PWD=${DB_PASS}" "${DB_CONTAINER}" mysqldump \
  --single-transaction \
  --no-tablespaces \
  --routines \
  --triggers \
  --set-gtid-purged=OFF \
  -u "${DB_USER}" \
  "${DB_NAME}" > "${RAW_SQL}"

echo "[$(date -u +%FT%TZ)] Compressing and encrypting backup (AES-256-CBC + PBKDF2)..."
gzip -9 -c "${RAW_SQL}" | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 100000 -pass "pass:${BACKUP_ENC_KEY}" -out "${ENC_FILE}"
rm -f "${RAW_SQL}"

sha256sum "${ENC_FILE}" > "${CHECKSUM_FILE}"
echo "[$(date -u +%FT%TZ)] Backup complete: ${ENC_FILE}"
echo "[$(date -u +%FT%TZ)] SHA-256: $(cat "${CHECKSUM_FILE}")"
