#!/usr/bin/env bash
# NIS-IAMS Encrypted MySQL 8.4 Restore & Verification Script
# Usage: ./infrastructure/scripts/restore-mysql.sh <encrypted_backup_file> [target_db]
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <encrypted_backup_file.sql.gz.enc> [target_db]" >&2
  exit 1
fi

ENC_FILE="$1"
TARGET_DB="${2:-nis_iams_restore_verify}"
DB_CONTAINER="${DB_CONTAINER:-nis-iams-mysql}"
DB_ROOT_PASS="${MYSQL_ROOT_PASSWORD:-NisRoot@2026!Dev}"
BACKUP_ENC_KEY="${BACKUP_ENCRYPTION_KEY:-NisBackupKey@2026!ChangeInProd}"

if [ -f "${ENC_FILE}.sha256" ]; then
  echo "[$(date -u +%FT%TZ)] Verifying SHA-256 checksum..."
  sha256sum -c "${ENC_FILE}.sha256"
fi

echo "[$(date -u +%FT%TZ)] Preparing target verification database: ${TARGET_DB}..."
docker exec -e "MYSQL_PWD=${DB_ROOT_PASS}" "${DB_CONTAINER}" mysql -u root -e "CREATE DATABASE IF NOT EXISTS \`${TARGET_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "[$(date -u +%FT%TZ)] Decrypting and restoring backup into ${TARGET_DB}..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass "pass:${BACKUP_ENC_KEY}" -in "${ENC_FILE}" \
  | gunzip -c \
  | docker exec -i -e "MYSQL_PWD=${DB_ROOT_PASS}" "${DB_CONTAINER}" mysql -u root "${TARGET_DB}"

echo "[$(date -u +%FT%TZ)] Verifying restored tables..."
TABLE_COUNT=$(docker exec -e "MYSQL_PWD=${DB_ROOT_PASS}" "${DB_CONTAINER}" mysql -N -s -u root -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${TARGET_DB}';")
echo "[$(date -u +%FT%TZ)] Restoration verified! Tables restored in ${TARGET_DB}: ${TABLE_COUNT}"
