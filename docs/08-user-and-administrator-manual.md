# 08. User Management & Administrator Operations Manual

## 1. Role Hierarchy (RBAC + ABAC)
| Role | Slug | Level | Core Responsibilities |
|---|---|---|---|
| Super Administrator | `super_admin` | 1 | Full institutional governance; sole authority to grant `super_admin` |
| System Administrator | `system_admin` | 10 | Platform configuration, officer provisioning, registry & monitoring |
| Application Administrator | `application_admin` | 20 | Registering/editing applications, categories, and integration adapters |
| Security Administrator | `security_admin` | 20 | MFA posture, session revocation, audit log integrity, security settings |
| Directorate Administrator | `directorate_admin` | 30 | Managing application access assignments within assigned Directorate |
| Formation Administrator | `formation_admin` | 40 | Managing officer access within assigned State Command / Formation |
| Read-Only Auditor | `read_only_auditor` | 50 | Read-only compliance inspection of users, registry, integrations, and audit logs |
| Standard Officer | `standard_officer` | 100 | Accessing only assigned operational applications |

## 2. Standard Administrative Procedures
### Provisioning an Officer
1. Navigate to **Administration -> User Management -> Provision Officer**.
2. Enter the official **NIS Service Number** (`NIS/YYYY/XXXXX`), full name, official `@immigration.gov.ng` email, Directorate, Formation, Rank, and least-privilege RBAC role(s).
3. Ensure the corresponding identity exists in Keycloak `nis-iams` realm with matching `service_number` attribute.

### Suspending an Officer & Emergency Session Revocation
1. Locate the officer in **User Management** and click **Suspend** (or **Revoke** for session-only termination).
2. Suspension immediately sets `status = suspended`, revokes all active rows in `user_sessions`, blocks further API requests (HTTP 401/403), and writes an immutable SHA-256 audit entry.

### Registering a New Application & Verifying Health
1. Navigate to **Administration -> Application Registry -> Register Application**.
2. Complete all ownership, support contact, hosting, and protocol fields. New records start as **Integration Pending** (never falsely marked Operational).
3. Configure the integration endpoint & encrypted credentials under **Administration -> Integrations** and click **Test Connection**.
4. Only after a live probe succeeds will operational status transition to **Operational** with recorded millisecond latency.

### Verifying Audit Trail Integrity
Navigate to **Administration -> Audit Logs** and click **Verify SHA-256 Integrity**. The backend recomputes and checks `previous_hash -> entry_hash` continuity across recorded events.
