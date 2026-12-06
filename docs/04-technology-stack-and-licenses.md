# 04. Technology Stack, Reference Repository Audit & License Register

## Reference Repositories Inspected (Section 3)
All 19 reference repositories were inspected via GitHub API prior to implementation to verify stability, architecture patterns, and licensing compatibility.

| # | Repository | Latest Release Observed | Licence | Role in NIS-IAMS |
|---|---|---|---|---|
| 1 | `Kiranism/next-shadcn-dashboard-starter` | v2.0.0 | MIT | Reference for Next.js App Router dashboard structure & feature slicing (UI not copied) |
| 2 | `shadcn-ui/ui` | shadcn@4.24.1 | MIT | Adopted composable Radix UI + Tailwind primitive architecture |
| 3 | `tailwindlabs/tailwindcss` | v4.3.5 | MIT | Adopted styling framework (`tailwindcss@4.3.3`) |
| 4 | `lucide-icons/lucide` | 1.88.0 | ISC | Adopted icon system (`lucide-react@1.88.0`) |
| 5 | `motiondivision/motion` | 15.x | MIT | Adopted restrained transitions (`motion@15.0.1`) |
| 6 | `vercel/next.js` | v16.5.0 | MIT | Adopted frontend framework (`next@16.5.0`, App Router) |
| 7 | `keycloak/keycloak` | 26.8.2 (Deployed 26.0) | Apache-2.0 | Primary Identity Provider (OIDC/PKCE, SAML 2.0, MFA) |
| 8 | `goauthentik/authentik` | 2026.11.0 | MIT / Enterprise | Reference only — not deployed |
| 9 | `apache/apisix` | 3.21.0 (Deployed 3.11.0) | Apache-2.0 | Selected primary API Gateway |
| 10 | `Kong/kong` | 3.9.5 | Apache-2.0 | Comparison reference only — not deployed |
| 11 | `backstage/backstage` | v1.57.4 | Apache-2.0 | Architectural reference for application catalogue & plugin metadata |
| 12 | `laravel/laravel` | v13.11.0 (Adopted v12.x for PHP 8.3) | MIT | Primary REST API backend skeleton |
| 13 | `laravel/framework` | v13.45.0 (Adopted v12.x) | MIT | Backend framework, policies, queues, validation, encryption |
| 14 | `OWASP/ASVS` | 5.0.0 | CC-BY-SA-4.0 | Security baseline (Level 2 + Level 3 admin controls) |
| 15 | `zaproxy/zaproxy` | v2.17.1 | Apache-2.0 | DAST security scanning reference |
| 16 | `microsoft/playwright` | v1.65.2 | Apache-2.0 | Adopted E2E, responsive & WCAG testing (`@playwright/test@1.65.2`) |
| 17 | `vitest-dev/vitest` | v5.1.2 | MIT | Adopted frontend unit/component test runner (`vitest@5.1.2`) |
| 18 | `pestphp/pest` | v5.3.7 (Adopted v3.8.7 for PHP 8.3) | MIT | Adopted backend unit & feature test runner |
| 19 | `larastan/larastan` | v3.16.0 | MIT | Adopted static analysis (`phpstan` Level 5) |

## Adopted Core Libraries & Licences
- **Frontend:** Next.js 16.5 (MIT), React 19.3 (MIT), TypeScript 5 (Apache-2.0), Tailwind CSS 4.3 (MIT), Radix UI Primitives (MIT), Lucide React 1.88 (ISC), Motion 15.0 (MIT), React Hook Form 7.93 (MIT), Zod 4.6 (MIT), TanStack Query 5.108 (MIT), `@axe-core/playwright` (MPL-2.0).
- **Backend:** PHP 8.3 (PHP License), Laravel 12 (MIT), Laravel Sanctum (MIT), `firebase/php-jwt` (BSD-3-Clause), `predis/predis` (MIT), Pest 3.8 (MIT), Larastan 3.16 (MIT).
- **Infrastructure:** MySQL 8.4 LTS (GPL-2.0), PostgreSQL 16 (PostgreSQL License), Keycloak 26 (Apache-2.0), Apache APISIX 3.11 (Apache-2.0), Redis 7 (RSALv2/SSPLv1), RabbitMQ 3.13 (MPL-2.0), NGINX 1.27 (2-Clause BSD), Prometheus (Apache-2.0), Grafana (AGPL-3.0), OpenTelemetry Collector (Apache-2.0).
