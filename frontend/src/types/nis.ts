export type OperationalStatus =
  | "operational"
  | "degraded"
  | "unavailable"
  | "maintenance"
  | "integration_pending"
  | "not_monitored";

export type IntegrationMethod =
  | "oidc"
  | "saml"
  | "api"
  | "legacy_adapter"
  | "external_controlled"
  | "local_secure_network";

export type AuthProtocol =
  | "oidc"
  | "saml2"
  | "oauth2"
  | "api_key"
  | "mtls"
  | "legacy_adapter"
  | "none";

export interface RoleSummary {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  hierarchy_level: number;
  is_system?: boolean;
  users_count?: number;
  permissions?: PermissionItem[];
}

export interface PermissionItem {
  id: number;
  slug: string;
  name: string;
  module: string;
  description: string | null;
}

export interface OfficerPreferences {
  compact_view?: boolean;
  email_alerts?: boolean;
  reduced_motion?: boolean;
  default_view?: "grid" | "list";
}

export interface OfficerUser {
  id: number;
  service_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  directorate: string;
  formation: string;
  rank: string;
  staff_classification: string;
  status: "active" | "suspended" | "inactive";
  mfa_enabled: boolean;
  preferred_timezone: string;
  preferences: OfficerPreferences;
  last_login_at: string | null;
  is_admin: boolean;
  roles: RoleSummary[];
  permissions: string[];
  active_sessions_count?: number;
  application_access_count?: number;
  suspended_reason?: string | null;
}

export interface SessionInfo {
  id: number;
  mfa_verified: boolean;
  reauthenticated?: boolean;
  ip_address?: string | null;
  user_agent?: string | null;
  is_current?: boolean;
  last_activity_at: string;
  expires_at: string;
  created_at?: string | null;
}

export interface CategorySummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  icon: string;
  sort_order?: number;
  is_active?: boolean;
  application_count?: number;
  applications_count?: number;
}

export interface HealthCheckEntry {
  status: OperationalStatus;
  http_status_code: number | null;
  response_time_ms: number | null;
  error_message: string | null;
  checked_at: string;
}

export interface PortalApplication {
  id: number;
  name: string;
  acronym: string;
  slug: string;
  description: string;
  logo_url: string | null;
  category: {
    id: number;
    slug: string;
    name: string;
    icon: string;
  } | null;
  category_id?: number;
  application_url: string;
  application_type?: string;
  hosting_environment?: string;
  integration_method: IntegrationMethod;
  auth_protocol: AuthProtocol;
  api_base_url?: string | null;
  assigned_user_groups?: string[];
  application_owner?: string;
  technical_administrator?: string;
  support_contact?: string;
  deployment_environment?: string;
  operational_status: OperationalStatus;
  sso_enabled: boolean;
  is_simulator: boolean;
  is_active?: boolean;
  last_health_check_at: string | null;
  last_response_time_ms: number | null;
  is_favourite?: boolean;
  accessed_at?: string;
  access_count?: number;
  user_access_count?: number;
  recent_health_checks?: HealthCheckEntry[];
  integration?: IntegrationRecord | null;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  severity: "info" | "warning" | "critical";
  target_directorate: string | null;
  is_pinned: boolean;
  is_active: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: "outage" | "integration_failure" | "maintenance" | "security" | "admin_change" | "announcement";
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  required_permission: string | null;
  read_at: string | null;
  created_at: string;
}

export interface DashboardPayload {
  summary: {
    authorized_applications: number;
    operational_count: number;
    degraded_or_issue_count: number;
    sso_enabled_count: number;
    favourites_count: number;
    unread_notifications: number;
  };
  categories: CategorySummary[];
  favourites: PortalApplication[];
  recently_accessed: PortalApplication[];
  frequently_accessed: PortalApplication[];
  announcements: AnnouncementItem[];
  applications: PortalApplication[];
}

export interface CredentialReference {
  id: number;
  credential_name: string;
  credential_type: "client_secret" | "api_key" | "certificate" | "webhook_secret";
  vault_reference: string | null;
  last_rotated_at: string | null;
  expires_at: string | null;
}

export interface IntegrationRecord {
  id: number;
  application_id: number;
  application?: PortalApplication;
  adapter_type: "oidc" | "saml" | "rest_api" | "legacy_adapter";
  endpoint_url: string;
  health_check_url: string | null;
  safe_auth_config?: Record<string, unknown>;
  timeout_seconds: number;
  retry_max_attempts: number;
  retry_backoff_ms: number;
  rate_limit_per_minute: number;
  health_check_interval_seconds: number;
  allowed_hosts: string[];
  circuit_state: "closed" | "open" | "half_open";
  consecutive_failures: number;
  last_tested_at: string | null;
  last_test_status: string | null;
  last_test_message: string | null;
  is_enabled: boolean;
  credentials?: CredentialReference[];
  failed_events_24h?: number;
}

export interface IntegrationEventItem {
  id: number;
  integration_id: number;
  correlation_id: string;
  event_type: string;
  direction: string;
  status: "pending" | "processing" | "succeeded" | "failed" | "dead_letter";
  attempts: number;
  http_status: number | null;
  latency_ms: number | null;
  error_message: string | null;
  created_at: string;
  integration?: {
    application?: { id: number; name: string; acronym: string };
  };
}

export interface AuditLogItem {
  id: number;
  event_uuid: string;
  actor_service_number: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  outcome: "success" | "failure" | "denied";
  ip_address: string | null;
  request_id: string | null;
  details: Record<string, unknown> | null;
  entry_hash: string;
  occurred_at: string;
}

export interface MonitoringPayload {
  applications: {
    total: number;
    operational: number;
    degraded: number;
    unavailable: number;
    maintenance: number;
    integration_pending: number;
    not_monitored: number;
  };
  users: {
    total: number;
    active: number;
    suspended: number;
    inactive: number;
    mfa_enrolled: number;
  };
  infrastructure: {
    database: { status: string; driver: string; latency_ms: number };
    redis: { status: string; latency_ms: number };
    keycloak: { status: string; latency_ms: number; issuer: string };
    api_gateway: { status: string; gateway: string; latency_ms: number };
    queue: { driver: string; pending_jobs: number; failed_jobs: number; status: string };
  };
  recent_auth_events: AuditLogItem[];
  recent_integration_failures: IntegrationEventItem[];
  checked_at: string;
}

export interface SystemSettingItem {
  id: number;
  key: string;
  value: string | number | boolean | null;
  raw_value: string | null;
  type: "string" | "integer" | "boolean" | "json";
  group: string;
  description: string | null;
  is_sensitive: boolean;
  updated_at: string | null;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}
