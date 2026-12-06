import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { IntegrationMethod, OperationalStatus } from "@/types/nis";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDateTime(iso: string | null | undefined, timeZone = "Africa/Lagos"): string {
  if (!iso) return "Never";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const STATUS_META: Record<
  OperationalStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  operational: {
    label: "Operational",
    dotClass: "bg-emerald-600",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  degraded: {
    label: "Degraded",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  unavailable: {
    label: "Unavailable",
    dotClass: "bg-red-600",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
  },
  maintenance: {
    label: "Maintenance",
    dotClass: "bg-blue-600",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  integration_pending: {
    label: "Integration Pending",
    dotClass: "bg-slate-500",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
  },
  not_monitored: {
    label: "Not Monitored",
    dotClass: "bg-zinc-400",
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-300",
  },
};

export const INTEGRATION_METHOD_LABELS: Record<IntegrationMethod, string> = {
  oidc: "OIDC Federated SSO",
  saml: "SAML 2.0 Federated",
  api: "REST API Connector",
  legacy_adapter: "Legacy Adapter",
  external_controlled: "External Controlled",
  local_secure_network: "Secure Local Network",
};
