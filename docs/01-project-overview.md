# 01. Project Overview — NIS-IAMS

## Official Application Name
**NIS-IAMS: Integrated Administrative Management System**  
**Institution:** Nigeria Immigration Service (NIS), Federal Republic of Nigeria

## Purpose and Scope
NIS-IAMS is an institutional enterprise application integration and central access platform designed to give authorised Nigeria Immigration Service officers a single, secure, role-governed entry point to independently operated NIS applications — regardless of each connected system's programming language, database engine, server platform, or hosting provider.

NIS-IAMS is **not** a static hyperlink portal and **does not** attempt to merge the databases of independent NIS applications (such as passport adjudication, border control, visa/residency, or personnel systems) into a single monolithic database.

## Core Capabilities Delivered
1. **Central Identity & Single Sign-On (Keycloak 26):** Officer authentication keyed by authoritative **NIS Service Number**, OIDC Authorization Code Flow + PKCE (`S256`), RS256 JWKS JWT verification, TOTP Multi-Factor Authentication, brute-force lockout protection, inactivity/absolute session timeouts, and immediate session revocation.
2. **Least-Privilege Access Control (RBAC + ABAC):** 8 institutional roles, 15 granular backend permissions, Directorate/Formation ABAC policy evaluation, and explicit officer-to-application access assignments enforced on every protected API endpoint.
3. **Enterprise Application Registry:** Zero-code registration, categorization (11 institutional categories), lifecycle governance, honest operational availability states, and transparent SSO status reporting.
4. **Modular Integration Engine:** Contract-driven adapters (`OIDC`, `SAML 2.0`, `REST API`, `Legacy Adapter`), SSRF outbound allowlist protection, AES-256 encrypted credential storage, idempotent exponential-backoff retries, circuit-breaker tracking, and correlation-tracked event logs.
5. **Central Monitoring & Immutable Audit Trail:** Live infrastructure probes (MySQL 8.4, Redis 7, Keycloak 26, Apache APISIX, Async Queues), Prometheus `/api/v1/metrics`, fleet health sweeps, outage alerting, and SHA-256 hash-chained tamper-evident audit logs.
6. **Distinctive NIS Institutional Interface:** Responsive, WCAG 2.2 AA accessible Next.js App Router portal tailored to NIS visual identity (`#207027`, `#123B27`, `#FFFFFF`, `#F7F9F7`, Inter typography).
