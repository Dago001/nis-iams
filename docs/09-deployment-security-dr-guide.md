# 09. Deployment, Environment, Security, Backup & Disaster Recovery Guide

## 1. Environment Separation
Maintain four isolated environments with separate databases, Keycloak realms, TLS certificates, and encryption keys:
- **Development:** `docker-compose.yml` + clearly marked integration simulators (`PIAP-SIM`, `PNRS-SIM`). Never use live officer personal data.
- **Testing:** Ephemeral CI/CD runners + SQLite/MySQL isolated verification databases.
- **Staging:** Mirrors production topology (`docker-compose.yml` + `docker-compose.prod.yml`) with synthetic officer accounts for UAT and smoke testing.
- **Production:** Government-managed private data centre / approved sovereign cloud behind perimeter firewall & WAF, requiring manual approval gate in `.github/workflows/ci-cd.yml`.

## 2. Production Infrastructure Topology
- **DNS & TLS:** Point `iams.immigration.gov.ng` to the NGINX TLS 1.2/1.3 edge (`infrastructure/nginx/nginx.conf`), terminating HTTPS with institutional CA certificates and HSTS (`max-age=63072000; includeSubDomains; preload`).
- **Network Segmentation:**
  - *DMZ VLAN:* NGINX Reverse Proxy (ports 80/443 only).
  - *Application VLAN:* Next.js Frontend (3000), Apache APISIX (9080), Laravel Backend + Queue Worker (9000), Keycloak (8080).
  - *Data VLAN (No direct internet ingress):* MySQL 8.4 LTS (3306), PostgreSQL 16 (5432), Redis 7 (6379), RabbitMQ 3 (5672).
  - *Observability VLAN:* Prometheus (9090), Grafana (3001), OpenTelemetry Collector (4317/4318).

## 3. Security Controls & Compliance (OWASP ASVS 5.0.0 L2/L3 & NDPA 2023)
- **Authentication & Session (ASVS V2/V3):** Keycloak OIDC PKCE `S256`, TOTP MFA, brute-force lockout, HttpOnly SameSite cookies, 30m idle / 8h absolute timeouts, server-side revocation.
- **Access Control (ASVS V4):** Deny-by-default RBAC + ABAC middleware & Laravel policies, privilege-escalation guard (`super_admin` assignment restricted), IDOR tests passed.
- **Validation & SSRF (ASVS V5/V12/V13):** Zod frontend + Laravel Form validation, parameterized Eloquent/PDO queries, `SsrfProtectionService` blocking metadata IPs and non-allowlisted hosts.
- **Cryptography & Audit (ASVS V6/V7):** AES-256 encrypted secrets at rest, automatic secret redaction in `AuditService`, immutable SHA-256 hash-chained `audit_logs`.
- **Nigeria Data Protection Act (NDPA) 2023 Alignment:** Data minimisation (no bulk duplication of passport/visa/HR records into NIS-IAMS), purpose limitation, role-restricted access, 7-year configurable audit retention (`audit_retention_days=2555`), encrypted backups. Formal DPIA sign-off must be completed with the NIS Data Protection Officer (DPO) and Legal Directorate prior to production cutover.

## 4. Backup & Disaster Recovery Procedure
- **Backup Script:** `infrastructure/scripts/backup-mysql.sh` executes consistent InnoDB dumps (`--single-transaction --no-tablespaces --routines --triggers`), compresses with `gzip -9`, encrypts with **AES-256-CBC + PBKDF2 (100,000 iterations)**, and emits a SHA-256 checksum.
- **Recommended Schedule:** Daily automated encrypted full backup (02:00 WAT) + binary log shipping / 6-hourly incremental snapshots replicated to off-site encrypted government backup storage; retain 30 daily, 12 monthly, and 7 yearly archives (Keycloak PostgreSQL backed up on identical schedule using `pg_dump`).
- **Restore & Verification Script:** `infrastructure/scripts/restore-mysql.sh <file.sql.gz.enc> [target_db]` verifies SHA-256 checksum, decrypts, restores, and verifies table counts.
- **RPO / RTO Governance:** Target **RPO <= 15 minutes** (with binlog/WAL archiving) and **RTO <= 2 hours** — final operational SLA targets must be formally ratified by NIS Infrastructure Management.

## 5. Troubleshooting & Maintenance
- **Keycloak JWKS Refresh:** If Keycloak signing keys are rotated, flush Laravel cache (`php artisan cache:clear`) to refresh cached JWKS immediately.
- **APISIX Route Reload:** Update `infrastructure/apisix/apisix.yaml` and reload APISIX container (`docker compose up -d --force-recreate apisix`).
- **Upgrades:** Run `composer audit`, `npm audit`, Larastan, Pest, Vitest, and Playwright regression suites in Staging before promoting any dependency or container image upgrade to Production.
