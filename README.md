# NIS-IAMS — Integrated Administrative Management System
### Nigeria Immigration Service

**NIS-IAMS** is an enterprise application integration, Single Sign-On (SSO), and central access management platform built for the **Nigeria Immigration Service (NIS)**. It provides authorised NIS personnel with a unified, role-governed portal to access independently operated NIS applications while maintaining full database and operational autonomy for every connected system.

---

## Architecture & Technology Stack

| Layer | Technology |
|---|---|
| **Frontend Portal** | Next.js 16 (App Router), TypeScript, React 19, Tailwind CSS 4, shadcn/ui (Radix), Lucide React, Motion, React Hook Form, Zod, TanStack Query |
| **Backend API & Integration Engine** | Laravel 12 (PHP 8.3), RESTful API v1, Sanctum, Policies/Middleware RBAC + ABAC, Queues, AES-256 Encryption, SHA-256 Hash-Chained Audit Trail |
| **Primary Application Database** | MySQL 8.4 LTS (InnoDB, `utf8mb4_unicode_ci`) |
| **Identity Provider (IdP)** | Keycloak 26 (OIDC Authorization Code + PKCE `S256`, SAML 2.0, TOTP MFA, Brute-Force Protection) backed by dedicated PostgreSQL 16 |
| **API Gateway & Reverse Proxy** | Apache APISIX 3.11 (Rate Limiting, CORS, Request IDs, Security Headers, Prometheus Metrics) & NGINX TLS 1.2/1.3 Edge |
| **Caching & Messaging** | Redis 7 & RabbitMQ 3.13 |
| **Observability** | Prometheus, Grafana, OpenTelemetry Collector, `/api/v1/metrics` |
| **Quality & Security Tooling** | Pest, Larastan (Level 5), Vitest, Playwright, Axe-core (WCAG 2.2 AA), k6, Trivy, `composer audit`, `npm audit` |

---

## Repository Structure

```
nis-iams/
├── backend/              # Laravel 12 Enterprise REST API, Integration Engine, Migrations, Seeders, Pest Tests
├── frontend/             # Next.js 16 Officer Portal & Administration Console, Vitest & Playwright Suites
├── infrastructure/       # Keycloak Realm, Apache APISIX, NGINX TLS, Prometheus/Grafana/OTel, Dockerfiles, Backup/Restore Scripts
├── simulators/           # Clearly-labeled Integration Simulators (OIDC Passport Portal & REST HR Service)
├── tests/performance/    # k6 Load Testing Scripts
├── docs/                 # Complete Technical Documentation, OpenAPI 3.1 Spec, ADRs, Test Report & Defect Register
├── .github/workflows/    # GitHub Actions CI/CD Pipeline
├── docker-compose.yml    # Development & Integration Stack
└── docker-compose.prod.yml
```

---

## Quick Start (Local Development & Integration Testing)

1. **Start Core Infrastructure (MySQL 8.4, PostgreSQL 16, Keycloak 26, Redis 7, Apache APISIX):**
   ```bash
   docker compose up -d mysql keycloak-db keycloak redis apisix
   ```
2. **Migrate & Seed Primary MySQL 8.4 Database:**
   ```bash
   cd backend && cp .env.example .env && php artisan migrate:fresh --seed
   php artisan serve --host=0.0.0.0 --port=8000
   ```
3. **Start Clearly-Labeled Integration Simulators (Development/Test Only):**
   ```bash
   node simulators/oidc-passport-sim/server.mjs &
   node simulators/api-hr-sim/server.mjs &
   ```
4. **Build & Run Next.js Frontend Portal:**
   ```bash
   cd frontend && npm ci && npm run build
   PORT=3000 node .next/standalone/server.js
   ```

### Development Test Officer Accounts (Keycloak `nis-iams` Realm — Non-Production Only)

| Role | NIS Service Number | Dev Password |
|---|---|---|
| Super Administrator | `NIS/2018/00101` | `NisAdmin@2026!Secure` |
| System & App Administrator | `NIS/2019/00205` | `NisSysAdmin@2026!Sec` |
| Standard Officer (Passport Directorate) | `NIS/2020/00412` | `NisOfficer@2026!Pass` |
| Read-Only Auditor | `NIS/2021/00899` | `NisAuditor@2026!View` |

---

## Documentation Index
- [01. Project Overview](docs/01-project-overview.md)
- [02. System Architecture & SSO Diagrams](docs/02-system-architecture.md)
- [03. Architecture Decision Records](docs/03-architecture-decision-records.md)
- [04. Technology Stack & License Register](docs/04-technology-stack-and-licenses.md)
- [05. Database Schema & ERD](docs/05-database-schema-and-erd.md)
- [06. OpenAPI 3.1 Specification](docs/06-openapi-spec.yaml)
- [07. Authentication, SSO & Application Integration Guide](docs/07-authentication-sso-and-integration-guide.md)
- [08. User Management & Administrator Manual](docs/08-user-and-administrator-manual.md)
- [09. Deployment, Security, NDPA 2023 & Disaster Recovery Guide](docs/09-deployment-security-dr-guide.md)
- [10. Final Testing Report, Defect Register & Readiness Matrix](docs/10-test-report-defect-register-and-readiness.md)
