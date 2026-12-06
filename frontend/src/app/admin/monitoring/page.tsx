"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Database, KeyRound, Network, RefreshCw, Server } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { MonitoringPayload } from "@/types/nis";

export default function AdminMonitoringPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();

  const monitoringQuery = useQuery({
    queryKey: ["admin-monitoring"],
    queryFn: () =>
      apiRequest<{ data: MonitoringPayload }>("/admin/monitoring").then((r) => r.data),
    enabled: Boolean(user && hasPermission("monitoring.view")),
    refetchInterval: 30_000,
  });

  const sweepMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ data: { checked_count: number } }>("/admin/monitoring/health-sweep", {
        method: "POST",
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["admin-monitoring"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({
        tone: "success",
        title: "Fleet Health Sweep Complete",
        description: `Probed ${res.data.checked_count} registered applications.`,
      });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Health Sweep Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const data = monitoringQuery.data;

  const infraBadge = (status?: string) =>
    status === "operational"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : status === "degraded"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-red-200 bg-red-50 text-red-800";

  return (
    <PortalShell
      title="System & Infrastructure Monitoring"
      subtitle="Live operational telemetry across MySQL 8.4, Redis, Keycloak Identity Provider, Apache APISIX Gateway, and integrated applications."
      actions={
        hasPermission("monitoring.manage") ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => sweepMutation.mutate()}
            disabled={sweepMutation.isPending}
          >
            <RefreshCw className={`h-4 w-4 ${sweepMutation.isPending ? "animate-spin" : ""}`} />
            {sweepMutation.isPending ? "Running Health Sweep..." : "Run Live Health Sweep"}
          </Button>
        ) : undefined
      }
    >
      {/* Core Infrastructure Health Cards */}
      <section aria-label="Core infrastructure health" className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5D52]">MySQL 8.4 LTS</span>
            <Database className="h-4 w-4 text-[#207027]" />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <Badge className={infraBadge(data?.infrastructure.database.status)}>
              {data?.infrastructure.database.status ?? "..."}
            </Badge>
            <span className="font-mono text-xs tabular-nums text-[#53665A]">
              {data ? `${data.infrastructure.database.latency_ms}ms` : ""}
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5D52]">Keycloak IdP</span>
            <KeyRound className="h-4 w-4 text-[#207027]" />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <Badge className={infraBadge(data?.infrastructure.keycloak.status)}>
              {data?.infrastructure.keycloak.status ?? "..."}
            </Badge>
            <span className="font-mono text-xs tabular-nums text-[#53665A]">
              {data ? `${data.infrastructure.keycloak.latency_ms}ms` : ""}
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5D52]">Apache APISIX</span>
            <Network className="h-4 w-4 text-[#207027]" />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <Badge className={infraBadge(data?.infrastructure.api_gateway.status)}>
              {data?.infrastructure.api_gateway.status ?? "..."}
            </Badge>
            <span className="font-mono text-xs tabular-nums text-[#53665A]">
              {data ? `${data.infrastructure.api_gateway.latency_ms}ms` : ""}
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5D52]">Redis Cache</span>
            <Server className="h-4 w-4 text-[#207027]" />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <Badge className={infraBadge(data?.infrastructure.redis.status)}>
              {data?.infrastructure.redis.status ?? "..."}
            </Badge>
            <span className="font-mono text-xs tabular-nums text-[#53665A]">
              {data ? `${data.infrastructure.redis.latency_ms}ms` : ""}
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5D52]">Async Queue</span>
            <Activity className="h-4 w-4 text-[#207027]" />
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <Badge className={infraBadge(data?.infrastructure.queue.status)}>
              {data?.infrastructure.queue.status ?? "..."}
            </Badge>
            <span className="font-mono text-xs tabular-nums text-[#53665A]">
              {data ? `${data.infrastructure.queue.failed_jobs} failed` : ""}
            </span>
          </div>
        </Card>
      </section>

      {/* Fleet & User Telemetry */}
      {data && (
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-[#123B27]">Registered Applications Breakdown</h2>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-emerald-50 p-3">
                <p className="text-xl font-bold tabular-nums text-emerald-800">{data.applications.operational}</p>
                <p className="text-[11px] font-medium text-emerald-900">Operational</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <p className="text-xl font-bold tabular-nums text-amber-800">{data.applications.degraded + data.applications.maintenance}</p>
                <p className="text-[11px] font-medium text-amber-900">Degraded / Maint.</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xl font-bold tabular-nums text-red-800">{data.applications.unavailable}</p>
                <p className="text-[11px] font-medium text-red-900">Unavailable</p>
              </div>
              <div className="rounded-lg bg-slate-100 p-3">
                <p className="text-xl font-bold tabular-nums text-slate-800">{data.applications.integration_pending}</p>
                <p className="text-[11px] font-medium text-slate-700">Integration Pending</p>
              </div>
              <div className="rounded-lg bg-zinc-100 p-3">
                <p className="text-xl font-bold tabular-nums text-zinc-800">{data.applications.not_monitored}</p>
                <p className="text-[11px] font-medium text-zinc-700">Not Monitored</p>
              </div>
              <div className="rounded-lg bg-[#EFF6F0] p-3">
                <p className="text-xl font-bold tabular-nums text-[#123B27]">{data.applications.total}</p>
                <p className="text-[11px] font-medium text-[#123B27]">Total Registered</p>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-[#123B27]">Officer Identity Posture</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
              <div className="rounded-lg bg-[#EFF6F0] p-3">
                <p className="text-xl font-bold tabular-nums text-[#123B27]">{data.users.total}</p>
                <p className="text-[11px] font-medium text-[#354B3E]">Total Officers</p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-3">
                <p className="text-xl font-bold tabular-nums text-emerald-800">{data.users.active}</p>
                <p className="text-[11px] font-medium text-emerald-900">Active</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xl font-bold tabular-nums text-red-800">{data.users.suspended}</p>
                <p className="text-[11px] font-medium text-red-900">Suspended</p>
              </div>
              <div className="rounded-lg bg-blue-50 p-3">
                <p className="text-xl font-bold tabular-nums text-blue-800">{data.users.mfa_enrolled}</p>
                <p className="text-[11px] font-medium text-blue-900">MFA Enrolled</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#687A70]">
              Telemetry refreshed: {formatDateTime(data.checked_at, user?.preferred_timezone)}
            </p>
          </Card>
        </div>
      )}

      {/* Recent Auth Events & Integration Failures */}
      {data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#123B27]">Recent Authentication Activity</h2>
            <div className="space-y-2">
              {data.recent_auth_events.slice(0, 8).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#EDF2EE] px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-[#123B27]">
                      {ev.actor_service_number || "UNKNOWN"}
                    </span>
                    <span className="ml-2 text-[#4A5D52]">{ev.action}</span>
                  </div>
                  <Badge
                    className={
                      ev.outcome === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-red-200 bg-red-50 text-red-800"
                    }
                  >
                    {ev.outcome}
                  </Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#123B27]">Recent Integration Failures</h2>
            {data.recent_integration_failures.length === 0 ? (
              <p className="text-xs text-[#687A70]">No integration failures recorded.</p>
            ) : (
              <div className="space-y-2">
                {data.recent_integration_failures.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-red-100 bg-red-50/40 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-red-900">
                        {ev.integration?.application?.acronym ?? "Integration"} ({ev.event_type})
                      </span>
                      <span className="text-[11px] text-red-700">{ev.status}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-red-800">{ev.error_message || "Connection failed"}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </PortalShell>
  );
}
