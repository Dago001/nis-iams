# 07. Authentication, SSO & Application Integration Guide

## 1. Central Authentication (Keycloak 26)
- **Primary Officer Identifier:** Authoritative **NIS Service Number** (e.g., `NIS/2020/00412`). Telephone numbers are rejected by schema validation and Keycloak realm policy.
- **Realm Configuration:** Version-controlled at `infrastructure/keycloak/nis-iams-realm.json` (realm: `nis-iams`).
- **OIDC Clients:**
  - `nis-iams-portal`: Public client enforcing **Authorization Code Flow with PKCE (`S256`)**, zero implicit flow, short-lived access tokens (5 min), refresh token rotation (`revokeRefreshToken: true`, `refreshTokenMaxReuse: 0`).
  - `nis-iams-backend`: Confidential client for backend token/admin integration.
  - `nis-passport-sim`: OIDC client for the clearly-marked Passport Integration Simulator (`http://localhost:4101`).
- **Protocol Mappers:** Maps `service_number`, `directorate`, `formation`, `rank`, and realm `roles` into verified RS256 ID & Access tokens.
- **MFA & Lockout:** Brute-force protection (5 failures -> lockout), minimum 12-character mixed-case/digit/symbol password policy, and RFC 6238 TOTP MFA enrollment/verification.

## 2. Integrating Independently Operated NIS Applications
Each connected NIS system retains its own database and hosting environment. Administrators onboard systems via **Administration -> Application Registry** and **Administration -> Integrations** without modifying NIS-IAMS source code.

### Supported Integration Patterns
1. **OIDC-Integrated Applications (Recommended Target):** Register an OIDC client in Keycloak `nis-iams` realm with `PKCE S256`, configure the `OidcIntegrationAdapter` with `/health`, and mark `sso_enabled=true` only after live verification passes.
2. **SAML 2.0 Applications:** Exchange IdP metadata from Keycloak (`/realms/nis-iams/protocol/saml/descriptor`) and validate the SP `EntityDescriptor` via `SamlIntegrationAdapter`.
3. **REST API Services:** Configure `RestApiIntegrationAdapter` with SSRF host allowlist, encrypted Bearer/API-key credential reference, timeouts (2–30s), idempotent exponential backoff retries, and HMAC-SHA256 webhook verification.
4. **Legacy Applications (No Native OIDC/SAML):**
   - **Short-Term Option A (Controlled Launch — Honest Non-SSO):** Register with `integration_method=legacy_adapter` or `external_controlled` and `sso_enabled=false`. NIS-IAMS enforces who can see/launch the app and audits every launch while clearly informing officers that a separate login is required. Password injection, credential replay, and insecure iframe embedding are **prohibited**.
   - **Medium-Term Option B (APISIX Signed Header-Assertion Adapter):** Place legacy web app behind Apache APISIX on an isolated private VLAN where APISIX validates the Keycloak OIDC session and forwards a short-lived asymmetrically signed identity assertion header (`X-NIS-Identity-Assertion`) verified by a lightweight adapter shim.
   - **Long-Term Migration Roadmap:** Upgrade legacy systems to native OpenID Connect (Authorization Code + PKCE) federated against Keycloak `nis-iams`.

## 3. Outbound Security & SSRF Controls
Every integration URL (`endpoint_url`, `health_check_url`, OIDC discovery, SAML metadata) is validated by `SsrfProtectionService`:
- Only `http://` and `https://` permitted.
- Embedded URL credentials rejected.
- Cloud metadata / link-local addresses (`169.254.169.254`, `169.254.0.0/16`, `0.0.0.0`, `metadata.google.internal`) unconditionally blocked.
- Target hostname must match the configured institutional allowlist (`NIS_ALLOWED_OUTBOUND_HOSTS` or integration-specific `allowed_hosts`).
