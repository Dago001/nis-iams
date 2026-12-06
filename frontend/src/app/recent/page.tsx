"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Clock } from "lucide-react";
import { AppLogoBadge } from "@/components/brand/NisEmblem";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { STATUS_META, formatDateTime } from "@/lib/utils";
import type { PortalApplication } from "@/types/nis";

export default function RecentApplicationsPage() {
  const { user, notify } = useAuth();

  const recentQuery = useQuery({
    queryKey: ["recent-applications"],
    queryFn: () => apiRequest<{ data: PortalApplication[] }>("/recent").then((r) => r.data),
    enabled: Boolean(user),
  });

  const handleLaunch = async (app: PortalApplication) => {
    try {
      const res = await apiRequest<{ data: { launch_url: string; notice: string } }>(
        `/applications/${app.id}/launch`,
        { method: "POST" }
      );
      notify({ tone: "info", title: `Launching ${app.acronym}`, description: res.data.notice });
      window.open(res.data.launch_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      notify({
        tone: "error",
        title: "Launch Failed",
        description: err instanceof ApiError ? err.message : "Could not launch.",
      });
    }
  };

  return (
    <PortalShell
      title="Recently Accessed Applications"
      subtitle="Chronological history of authorised applications you launched from NIS-IAMS."
    >
      {(recentQuery.data ?? []).length === 0 && !recentQuery.isLoading ? (
        <Card className="p-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-[#687A70]" />
          <p className="mt-3 text-sm font-medium text-[#123B27]">No recent launches recorded yet.</p>
          <p className="mt-1 text-xs text-[#53665A]">
            Launch an authorised application from Overview or All Applications to record history.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {(recentQuery.data ?? []).map((app) => {
            const status = STATUS_META[app.operational_status] ?? STATUS_META.not_monitored;
            return (
              <Card key={app.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <AppLogoBadge acronym={app.acronym} iconName={app.category?.icon} />
                  <div>
                    <h2 className="text-sm font-semibold text-[#10241A]">{app.name}</h2>
                    <p className="mt-0.5 text-xs text-[#4A5D52]">
                      Last accessed {formatDateTime(app.accessed_at, user?.preferred_timezone)} &bull;{" "}
                      <span className="tabular-nums">{app.access_count ?? 1} launches</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={status.badgeClass}>{status.label}</Badge>
                  <Button size="sm" variant="primary" onClick={() => handleLaunch(app)}>
                    Open
                    <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </PortalShell>
  );
}
