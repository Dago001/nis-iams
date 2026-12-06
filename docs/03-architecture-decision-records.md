# 03. Architecture Decision Records (ADRs)

## ADR-001: Separate PostgreSQL 16 Database for Keycloak Identity Services
- **Status:** Accepted
- **Context:** NIS-IAMS uses MySQL 8.4 LTS as its primary application database. Keycloak 26 requires a database engine officially supported and thoroughly tested for its Liquibase schema migrations and transactional locks.
- **Decision:** Deploy PostgreSQL 16 (`postgres:16-alpine`) dedicated exclusively to Keycloak, while keeping MySQL 8.4 LTS (`mysql:8.4`, InnoDB) for NIS-IAMS application data.
- **Consequences:** Eliminates MySQL/Keycloak compatibility edge cases, enforces blast-radius isolation between credentials and portal records, and follows Section 2 guidance.

## ADR-002: Keycloak as Sole Primary Identity Provider
- **Status:** Accepted
- **Context:** Both Keycloak and Authentik were inspected as reference identity platforms.
- **Decision:** Standardise on **Keycloak 26** (Apache-2.0) for OIDC Authorization Code + PKCE, SAML 2.0, TOTP MFA, brute-force protection, and Service Number attribute mapping. Authentik is not deployed.
- **Consequences:** Single source of truth for authentication with broad government and enterprise OIDC/SAML interoperability.

## ADR-003: Apache APISIX as Primary API Gateway (Declarative Standalone Mode)
- **Status:** Accepted
- **Context:** Apache APISIX and Kong Gateway were reviewed.
- **Decision:** Deploy **Apache APISIX 3.11** (Apache-2.0) in declarative YAML standalone mode for deterministic, Git-versioned routing, rate limiting (`limit-count`), strict CORS, security header injection, request correlation IDs (`X-Request-Id`), and native Prometheus metrics export.
- **Consequences:** Zero configuration drift across Dev/Test/Staging/Prod and lower operational footprint than etcd-backed clusters in single-node dev/test environments (with etcd clustering available for HA production).

## ADR-004: Modular Laravel 12 Backend Monolith over Premature Microservices
- **Status:** Accepted
- **Context:** Section 12 advises against introducing microservices for every module without operational justification.
- **Decision:** Structure the backend as a cleanly modular Laravel 12 REST API separating Controllers, Services, Integration Adapters, Policies, Middleware, Models, and Async Queue Jobs.
- **Consequences:** Strong transactional integrity for RBAC + audit hash chaining, low deployment complexity, and clean seams to extract the Integration Engine worker later if throughput demands it.

## ADR-005: HttpOnly SameSite Cookie Sessions Proxied Same-Origin Through Next.js & APISIX
- **Status:** Accepted
- **Context:** Exposing JWTs in `localStorage` or URL query parameters creates XSS token-exfiltration risks.
- **Decision:** Store opaque high-entropy session tokens in `HttpOnly`, `SameSite=Lax` (`Secure=true` in production TLS) cookies hashed with SHA-256 in `user_sessions`, enforcing sliding inactivity timeouts (30 min), absolute timeouts (8 hr), and instant server-side revocation.
- **Consequences:** Protects session material from JavaScript XSS access and enables instant revocation on logout or officer suspension.

## ADR-006: Honest Operational Status & Clear Separation of Integration Simulators
- **Status:** Accepted
- **Context:** Claiming unverified applications are operational or SSO-enabled creates operational and security hazards.
- **Decision:** Newly registered applications default to `integration_pending`; `operational` status is only recorded after a verified live health probe succeeds. Non-OIDC/SAML apps cannot set `sso_enabled=true`. Development test apps (`PIAP-SIM`, `PNRS-SIM`) are explicitly flagged `is_simulator=true` in database, API, and UI.
