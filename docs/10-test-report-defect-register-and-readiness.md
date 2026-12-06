# 10. Final Test Report, Defect Register, Development Log & Readiness Matrix

**Report Date:** 2026-12-06  
**Environment Verified:** Local Containerised Integration Stack (MySQL 8.4 LTS, PostgreSQL 16, Keycloak 26.0, Redis 7, Apache APISIX 3.11, Laravel 12 on PHP 8.3.6, Next.js 16.5 Standalone Production Build on Node 22, OIDC & REST Simulators)

---

## 1. Executed Test Suites & Observed Results

| Test Category | Tool / Command | Result | Evidence Summary |
|---|---|---|---|
| **Backend Static Analysis** | Larastan (`./vendor/bin/phpstan analyse` Level 5) | **PASS** | `0 errors` across 50 PHP source files |
| **Backend Unit & Feature Tests** | Pest (`./vendor/bin/pest`) | **PASS** | `20 passed (112 assertions)` covering SSRF protection, TOTP MFA, SHA-256 immutable audit chain + secret redaction, HMAC webhooks, Service Number login, lockout, suspension session revocation, RBAC/ABAC least privilege, IDOR denial, honest registry status/SSO guards, encrypted credential non-disclosure, health state transitions & idempotency |
| **Frontend TypeScript Check** | `tsc --noEmit` | **PASS** | `0 errors` under strict TypeScript settings |
| **Frontend Linting** | `npm run lint` (`eslint`) | **PASS** | `0 errors, 0 warnings` |
| **Frontend Unit & Component Tests** | Vitest (`npm run test`) | **PASS** | `2 test files, 6 tests passed` (Zod schemas + `ApplicationCard`) |
| **Production Bundle Build** | `npm run build` (`next build`) | **PASS** | All 22 App Router routes compiled & standalone bundle generated cleanly |
| **End-to-End Officer & Admin Workflows** | Playwright (`npx playwright test`) | **PASS** | `4 passed (17.7s)` against live Next.js + APISIX + Laravel + MySQL + Redis + Keycloak + Simulators |
| **Real OIDC PKCE SSO Verification** | Playwright Test 3 (`PIAP-SIM` -> Keycloak 26) | **PASS** | Authorization Code + PKCE (`S256`) login verified with `NIS/2020/00412` claims |
| **Responsive Design (9 Viewports)** | Playwright Test 4 (`360, 375, 390, 414, 768, 1024, 1280, 1440, 1920px`) | **PASS** | `<= 1px` horizontal overflow across all 9 viewports |
| **Accessibility (WCAG 2.2 AA)** | `@axe-core/playwright` (`wcag2a, wcag2aa, wcag21aa, wcag22aa`) | **PASS** | `0 violations` on `/login` and `/dashboard` |
| **Dependency Security Audits** | `composer audit` & `npm audit` | **PASS** | `0 vulnerabilities` (PHP & JS) |
| **HTTP Security Headers** | Live `curl` probe through APISIX | **PASS** | Verified `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`, `X-Request-Id`, `X-Gateway: NIS-IAMS-APISIX` |
| **Encrypted Backup & Restore** | `backup-mysql.sh` + `restore-mysql.sh` | **PASS** | AES-256-CBC PBKDF2 encrypted dump, SHA-256 verified `OK`, all 29 InnoDB tables restored cleanly with 0 warnings |
| **Concurrent Latency Benchmark** | 100 concurrent requests (concurrency 10) across APISIX + Next.js | **PASS** | `0.00%` error rate, `p50: 100.7ms`, `p95: 357.6ms` (<500ms target), `p99: 393.0ms` |

---

## 2. Defect Register (Identified, Fixed & Retested)

| ID | Severity | Description | Root Cause | Resolution | Retest Result |
|---|---|---|---|---|---|
| **DEF-001** | Medium | `nis-iams-apisix` Docker container reported `unhealthy` despite serving `/gateway/health` | `curl` binary absent in minimal `apache/apisix:3.11.0-debian` container image | Updated `docker-compose.yml` healthcheck to native bash `/dev/tcp/127.0.0.1/9080` HTTP probe | **PASS** — `Up (healthy)` |
| **DEF-002** | Medium | `backup-mysql.sh` emitted `mysqldump` PROCESS privilege warning and CLI `-p` password warning | Least-privilege MySQL app user lacked `PROCESS` privilege for tablespaces; `-p` visible in process args | Added `--no-tablespaces` and passed credentials via `docker exec -e MYSQL_PWD=...` in backup and restore scripts | **PASS** — 0 warnings, 29 tables restored |
| **DEF-003** | Low | `HEAD /api/v1/health` returned 404 from APISIX | `HEAD` HTTP method omitted from `nis-iams-api-v1` route methods list | Added `HEAD` to `infrastructure/apisix/apisix.yaml` | **PASS** |
| **DEF-004** | High | `/dashboard` exhibited `220px` horizontal overflow on `360px` mobile viewport | CSS Grid items (`ApplicationCard` & Favourites/Recent `Card`s) lacked `min-w-0`, causing grid tracks to expand to `min-content` | Added `min-w-0` on `ApplicationCard` and Dashboard grid cards + `shrink-0` on action buttons | **PASS** — 0px overflow across all 9 viewports |
| **DEF-005** | High | `PIAP-SIM` OIDC Simulator rendered `Service Number: N/A` after Keycloak redirect | Simulator called `/userinfo` on `127.0.0.1:8080` while JWT `iss` was `localhost:8080` | Aligned `/userinfo` call to matching issuer host and decoded verified `id_token` claims cleanly | **PASS** — `NIS/2020/00412` rendered on SSO return |
| **DEF-006** | High | APISIX strict auth rate limit (`30/min`) blocked normal `/api/v1/auth/me` session checks under load | Route pattern `/api/v1/auth/*` grouped read-only session checks with login/MFA endpoints | Scoped strict brute-force limit specifically to `/api/v1/auth/login` and `/api/v1/auth/mfa/verify` | **PASS** — all 4 E2E suites green |
| **DEF-007** | Medium | ESLint React 19 `react-hooks/set-state-in-effect` flagged 4 state synchronization hooks | Direct synchronous `setState` inside `useEffect` in `PortalShell`, `AppProviders`, `ProfilePage`, and `AdminSettingsPage` | Refactored to event-driven handlers, async cancellation flag, and derived draft overlays | **PASS** — `0 errors, 0 warnings` |

---

## 3. Honest Production Acceptance & Verification Matrix (Section 21)

Per Section 21, features are classified strictly by their **verified stage** (never inflating local verification to Staging or Production verification):

| Requirement | Verification Stage Achieved | Remaining Gate for Production Cutover |
|---|---|---|
| Application Build (`next build` + Dockerfiles) | **End-to-End Tested** | Build & Trivy scan in NIS Staging CI/CD runner |
| TypeScript & Larastan Static Checks | **Unit / Static Verified** (`0 errors`) | Maintained automatically in CI |
| Frontend Screens (All 22 routes) | **End-to-End Tested** | NIS UAT sign-off in Staging |
| Backend REST API & MySQL 8.4 Migrations | **Integration & E2E Tested** | Provision hardened production MySQL 8.4 cluster |
| Keycloak Authentication & TOTP MFA | **Integration & E2E Tested** | Configure production TLS domain (`iams.immigration.gov.ng`), rotate realm secrets, enforce mandatory MFA policy |
| Single Sign-On (OIDC PKCE) | **E2E Verified (with PIAP-SIM Simulator)** | Onboard real production NIS applications (MIDAS, CERPAC, EDMS, Passport) once approved endpoints & client metadata are supplied |
| Backend RBAC/ABAC Authorisation | **Unit, Integration & E2E Tested** | Formal NIS Management approval of final role hierarchy |
| Application Registry & Categories | **Integration & E2E Tested** | Populate approved production NIS application metadata |
| Integration Engine (Adapters, SSRF, Secrets, Health) | **Unit, Integration & E2E Tested (Simulators)** | Connect approved NIS network allowlists & Vault/KMS secret store |
| Responsive Design (360px–1920px) | **E2E Verified (Chromium)** | Cross-browser manual verification on Edge, Firefox, Safari, Android Chrome, iOS Safari in Staging |
| Accessibility (WCAG 2.2 AA) | **Automated Axe-core Verified (0 violations)** | Manual screen-reader walkthrough (NVDA / VoiceOver) in UAT |
| Security Controls & Dependency Audits | **Security Assessed (`0 CVEs`, ASVS controls tested)** | Full OWASP ZAP DAST scan, container Trivy scan, & independent penetration test in Staging |
| Performance & Scalability | **Local Load Tested (`p95 357ms`, `0%` errors)** | Execute `tests/performance/k6-load-test.js` against Staging hardware with agreed NIS concurrent-officer targets |
| Backup & Restoration | **Verified (AES-256 + 29 tables restored)** | Verify off-site backup replication & ratify RPO/RTO with NIS Infrastructure |
| NDPA 2023 Compliance | **Privacy-by-Design Implemented** | Complete formal DPIA sign-off with NIS DPO and Legal Directorate |

---

## 4. Outstanding Institutional Dependencies (Requires NIS Management Input)
1. Approved production URLs, OIDC/SAML client metadata, and network VLAN allowlists for real NIS applications (`MIDAS`, `CERPAC`, `NIS-EDMS`, `IWIP`, Passport, HR).
2. Authoritative NIS personnel directory synchronization feed specification (HR API or LDAP/AD federation parameters).
3. Institutional TLS certificates for `iams.immigration.gov.ng` and sovereign cloud / HQ data centre hosting specifications.
4. Ratification of the 8-role RBAC hierarchy, RPO/RTO disaster recovery targets, and NDPA 2023 DPIA sign-off.
