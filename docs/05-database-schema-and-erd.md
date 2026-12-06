# 05. Database Schema & Entity Relationship Diagram (MySQL 8.4 LTS)

## Storage Engine & Standards
- **Engine:** MySQL 8.4 LTS (`InnoDB`, `utf8mb4_unicode_ci`)
- **Timestamps:** Stored strictly in UTC (`timestamp` columns) and converted to each officer's `preferred_timezone` (default `Africa/Lagos`) at the presentation layer.
- **Credential Hygiene:** Keycloak passwords are **never** duplicated into MySQL. The `users.password` column is nullable and reserved exclusively for offline automated Pest test suites (`APP_ENV=testing`). Integration secrets in `integration_credentials_references` and `application_integrations.auth_config_encrypted` are encrypted at rest with AES-256-CBC via Laravel `Crypt` and excluded from JSON serialization.

## Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : granted_to
    ROLES ||--o{ ROLE_PERMISSION : contains
    PERMISSIONS ||--o{ ROLE_PERMISSION : linked
    USERS ||--o{ USER_SESSIONS : owns
    USERS ||--o{ USER_APPLICATION_ACCESS : granted
    APPLICATIONS ||--o{ USER_APPLICATION_ACCESS : targets
    APPLICATION_CATEGORIES ||--o{ APPLICATIONS : classifies
    APPLICATIONS ||--o{ APPLICATION_PERMISSIONS : policy_rules
    ROLES ||--o{ APPLICATION_PERMISSIONS : scoped_role
    APPLICATIONS ||--o| APPLICATION_INTEGRATIONS : configured_by
    APPLICATION_INTEGRATIONS ||--o{ INTEGRATION_CREDENTIALS_REFERENCES : uses_secrets
    APPLICATION_INTEGRATIONS ||--o{ INTEGRATION_EVENTS : emits
    APPLICATIONS ||--o{ APPLICATION_HEALTH_CHECKS : telemetry
    USERS ||--o{ USER_FAVOURITES : pins
    APPLICATIONS ||--o{ USER_FAVOURITES : pinned_by
    USERS ||--o{ RECENTLY_ACCESSED_APPLICATIONS : launches
    APPLICATIONS ||--o{ RECENTLY_ACCESSED_APPLICATIONS : launched_by
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : actor
    USERS ||--o{ ANNOUNCEMENTS : publishes
    USERS ||--o{ SYSTEM_SETTINGS : updates
```

## Table Reference Summary
| Table | Purpose | Key Constraints & Indexes |
|---|---|---|
| `users` | Central officer identity reference synced from Keycloak | `UNIQUE(service_number)`, `UNIQUE(keycloak_sub)`, `UNIQUE(email)`, indexes on `directorate`, `formation`, `status` |
| `roles` | 8 institutional + custom RBAC roles | `UNIQUE(slug)`, `hierarchy_level` |
| `permissions` | 15 granular backend action permissions | `UNIQUE(slug)`, index on `module` |
| `role_permission` | Role-to-permission pivot | Composite PK `(role_id, permission_id)`, cascading FKs |
| `user_roles` | Officer-to-role assignments with `assigned_by` | `UNIQUE(user_id, role_id)` |
| `user_sessions` | Active session ledger supporting sliding/absolute expiry & revocation | `UNIQUE(session_token_hash)`, indexes on `last_activity_at`, `expires_at`, `revoked_at` |
| `application_categories` | Configurable application taxonomy (11 default categories) | `UNIQUE(slug)`, index on `is_active` |
| `applications` | Enterprise application registry (all Section 6 metadata) | `UNIQUE(slug)`, FK `category_id` (`RESTRICT`), indexes on `acronym`, `integration_method`, `operational_status`, `(category_id, is_active)` |
| `application_permissions` | RBAC + ABAC (`role_id`, `directorate`, `formation`) policy rules | Cascading FKs on `application_id`, `role_id` |
| `user_application_access` | Explicit per-officer application grants with optional `expires_at` | `UNIQUE(user_id, application_id)` |
| `application_integrations` | Adapter type, endpoints, timeouts, retries, rate limits, SSRF allowlist, circuit breaker | `UNIQUE(application_id)`, encrypted `auth_config_encrypted` |
| `integration_credentials_references` | Encrypted secret storage & vault metadata (never serialized) | `UNIQUE(integration_id, credential_name)` |
| `application_health_checks` | Historical live health probe telemetry | Composite index `(application_id, checked_at)` |
| `integration_events` | Outbound/inbound/health events with `correlation_id` & `idempotency_key` | `UNIQUE(idempotency_key)`, index `(integration_id, created_at)` |
| `user_favourites` | Officer pinned favourite apps | `UNIQUE(user_id, application_id)` |
| `recently_accessed_applications` | Per-officer launch history & access frequency counter | `UNIQUE(user_id, application_id)`, index on `accessed_at` |
| `notifications` | User and permission-gated institutional alerts | Indexes on `(user_id, read_at)`, `required_permission` |
| `announcements` | Pinned and directorate-scoped official circulars | Indexes on `target_directorate`, `is_active` |
| `audit_logs` | Immutable SHA-256 hash-chained audit trail | `UNIQUE(event_uuid)`, `UNIQUE(entry_hash)`, indexes on `actor_service_number`, `action`, `outcome`, `occurred_at` |
| `system_settings` | Typed key-value configuration | `UNIQUE(key)`, index on `group` |
