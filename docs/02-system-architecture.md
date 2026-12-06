# 02. System Architecture — NIS-IAMS

## Architectural Separation
NIS-IAMS separates concerns across six enterprise layers while preserving full database and runtime autonomy for all independently operated NIS applications.

```mermaid
flowchart TB
    Officer["Authorised NIS Officer (Desktop / Tablet / Mobile)"]
    Edge["NGINX Reverse Proxy (TLS 1.2/1.3, CSP, HSTS)"]
    FE["Presentation Layer: Next.js 16 (App Router, TypeScript, Tailwind, shadcn/ui)"]
    GW["API Gateway Layer: Apache APISIX 3.11 (Routing, Rate Limit, CORS, Request-ID, Metrics)"]
    BE["Application & Integration Layer: Laravel 12 (PHP 8.3, RBAC/ABAC, Integration Engine, Queues)"]
    KC["Identity & Access Layer: Keycloak 26 (OIDC/PKCE, SAML 2.0, TOTP MFA, Brute-Force Lockout)"]
    MYSQL[("Primary Data Layer: MySQL 8.4 LTS (InnoDB)")]
    PG[("Dedicated IdP DB: PostgreSQL 16 (Keycloak Only)")]
    REDIS[("Redis 7 (Cache, Throttling, Queues)")]
    RMQ[("RabbitMQ 3 (Async Integration Events / DLX)")]
    MON["Monitoring Layer: Prometheus, Grafana, OpenTelemetry"]

    APP1["OIDC Federated App (e.g. PIAP-SIM / Passport)"]
    APP2["REST API Service (e.g. PNRS-SIM / HR)"]
    APP3["SAML 2.0 / Legacy Adapter Systems (MIDAS, CERPAC, EDMS)"]

    Officer --> Edge
    Edge --> FE
    Edge --> GW
    Edge --> KC
    FE -->|Same-origin /api/v1| GW
    FE -->|OIDC PKCE| KC
    GW --> BE
    BE --> MYSQL
    BE --> REDIS
    BE --> RMQ
    BE -->|JWKS / Token Verify| KC
    KC --> PG
    BE -->|SSRF-Guarded Adapters| APP1
    BE -->|Bearer / HMAC REST| APP2
    BE -->|SAML / Controlled Adapter| APP3
    MON -->|Scrape Metrics| GW
    MON -->|Scrape /api/v1/metrics| BE
    MON -->|Health / Metrics| KC
```

## Authentication & Single Sign-On Flow

```mermaid
sequenceDiagram
    actor Officer as NIS Officer
    participant Portal as Next.js Portal (NIS-IAMS)
    participant APISIX as Apache APISIX Gateway
    participant API as Laravel Backend
    participant KC as Keycloak 26 IdP
    participant App as OIDC Federated App (PIAP-SIM)

    Officer->>Portal: Open NIS-IAMS Portal
    Portal->>KC: Redirect Authorization Code + PKCE (S256)
    Officer->>KC: Enter NIS Service Number + Password (+ TOTP MFA)
    KC-->>Portal: Redirect with Authorization Code + State
    Portal->>APISIX: POST /api/v1/auth/oidc/callback (code + code_verifier)
    APISIX->>API: Forward with X-Request-Id & rate limit check
    API->>KC: Exchange code + PKCE verifier for JWT tokens
    KC-->>API: RS256 Signed ID & Access Tokens
    API->>API: Verify RS256 signature via JWKS, iss, exp, nonce
    API->>API: Sync officer profile & RBAC roles, create UserSession
    API-->>Portal: Set HttpOnly, SameSite=Lax session cookie + officer claims
    Officer->>Portal: Launch Authorised OIDC Application
    Portal->>APISIX: POST /api/v1/applications/{id}/launch
    APISIX->>API: Enforce RBAC/ABAC policy & record audit log
    API-->>Portal: Return verified launch URL & SSO metadata
    Portal->>App: Open OIDC Federated App
    App->>KC: Seamless OIDC SSO (active Keycloak session)
    KC-->>App: Issued OIDC claims for NIS Service Number
```

## Database Isolation Principle
- **NIS-IAMS MySQL 8.4 LTS** stores only portal metadata, registry records, access assignments, encrypted integration references, health telemetry, preferences, notifications, and immutable audit logs.
- **Keycloak PostgreSQL 16** stores identity credentials, MFA secrets, OIDC client metadata, and federation state exclusively for Keycloak.
- **Connected NIS Applications** retain their independent databases and servers; sensitive operational records are never bulk-copied into NIS-IAMS.
