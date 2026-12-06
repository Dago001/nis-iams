"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { AppLogoBadge } from "@/components/brand/NisEmblem";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { INTEGRATION_METHOD_LABELS, STATUS_META, cn, formatDateTime } from "@/lib/utils";
import type { PortalApplication } from "@/types/nis";

export default function ApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const { user, notify } = useAuth();
  const [launching, setLaunching] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ["application-detail", params.id],
    queryFn: () =>
      apiRequest<{ data: PortalApplication }>(`/applications/${params.id}`).then((r) => r.data),
    enabled: Boolean(user && params.id),
  });

  const handleLaunch = async () => {
    if (!detailQuery.data) return;
    setLaunching(true);
    try {
      const res = await apiRequest<{ data: { launch_url: string; notice: string } }>(
        `/applications/${detailQuery.data.id}/launch`,
        { method: "POST" }
      );
      notify({
        tone: "info",
        title: `Launching ${detailQuery.data.acronym}`,
        description: res.data.notice,
      });
      window.open(res.data.launch_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      notify({
        tone: "error",
        title: "Launch Denied",
        description: err instanceof ApiError ? err.message : "Not authorised to launch.",
      });
    } finally {
      setLaunching(false);
    }
  };

  const app = detailQuery.data;
  const status = app ? STATUS_META[app.operational_status] : STATUS_META.not_monitored;

  return (
    <PortalShell
      title={app ? app.name : "Application Details"}
      subtitle={app ? `${app.acronym} • ${app.category?.name ?? "NIS Application"}` : "Loading metadata..."}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/applications">
              <ArrowLeft className="h-4 w-4" />
              Back to Catalogue
            </Link>
          </Button>
          {app && (
            <Button variant="primary" size="sm" onClick={handleLaunch} disabled={launching}>
              <span>{launching ? "Opening..." : "Access Application"}</span>
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      }
    >
      {detailQuery.isError ? (
        <Card className="p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-700" />
          <h2 className="mt-3 text-lg font-semibold text-[#123B27]">Access Denied or Unavailable</h2>
          <p className="mt-1 text-sm text-[#4A5D52]">
            {detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : "You are not authorised to view this application."}
          </p>
        </Card>
      ) : !app ? (
        <Card className="h-64 animate-pulse bg-[#EEF3EF]" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-2">
            <div className="flex items-start gap-4">
              <AppLogoBadge acronym={app.acronym} iconName={app.category?.icon} className="h-14 w-14" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={status.badgeClass}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} />
                    {status.label}
                  </Badge>
                  {app.sso_enabled ? (
                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Federated SSO Enabled
                    </Badge>
                  ) : (
                    <Badge className="border-slate-300 bg-slate-100 text-slate-700">
                      Separate Application Login Required
                    </Badge>
                  )}
                  {app.is_simulator && (
                    <Badge className="border-amber-300 bg-amber-50 text-amber-900">
                      Integration Simulator
                    </Badge>
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#354B3E]">{app.description}</p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-[#E8EFE9] pt-6 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Integration Method
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#10241A]">
                  {INTEGRATION_METHOD_LABELS[app.integration_method]} ({app.auth_protocol.toUpperCase()})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Deployment &amp; Hosting
                </dt>
                <dd className="mt-1 text-sm font-medium capitalize text-[#10241A]">
                  {app.deployment_environment} &bull; {(app.hosting_environment || "").replace(/_/g, " ")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Application Owner
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#10241A]">{app.application_owner}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Technical Administrator
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#10241A]">
                  {app.technical_administrator}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Support Contact
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#207027]">{app.support_contact}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                  Endpoint URL
                </dt>
                <dd className="mt-1 truncate font-mono text-xs text-[#4A5D52]">
                  {app.application_url}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6">
            <h2 className="text-sm font-semibold text-[#123B27]">Recent Health Telemetry</h2>
            <p className="mt-1 text-xs text-[#53665A]">
              Last verified: {formatDateTime(app.last_health_check_at, user?.preferred_timezone)}
            </p>
            <div className="mt-4 space-y-2.5">
              {(app.recent_health_checks ?? []).length === 0 ? (
                <p className="text-xs text-[#687A70]">No health probes recorded yet.</p>
              ) : (
                app.recent_health_checks?.map((hc, i) => (
                  <div
                    key={`${hc.checked_at}-${i}`}
                    className="rounded-lg border border-[#E8EFE9] bg-[#FAFDFB] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-[#123B27]">
                        {hc.status.replace(/_/g, " ")}
                      </span>
                      <span className="tabular-nums text-[#53665A]">
                        {hc.http_status_code ? `HTTP ${hc.http_status_code}` : "No HTTP"}
                        {hc.response_time_ms !== null ? ` • ${hc.response_time_ms}ms` : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#687A70]">
                      {formatDateTime(hc.checked_at, user?.preferred_timezone)}
                    </p>
                    {hc.error_message && (
                      <p className="mt-1 text-[11px] text-amber-800">{hc.error_message}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}
    </PortalShell>
  );
}
