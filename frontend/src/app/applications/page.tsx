"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { ApplicationCard } from "@/components/portal/ApplicationCard";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Card, Input, NativeSelect } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import type { DashboardPayload, PortalApplication } from "@/types/nis";

function ApplicationsCatalogueInner() {
  const searchParams = useSearchParams();
  const { user, notify } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState(searchParams.get("search") || "");
  const [category, setCategory] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [method, setMethod] = React.useState("all");
  const [launchingId, setLaunchingId] = React.useState<number | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiRequest<{ data: DashboardPayload }>("/dashboard").then((r) => r.data),
    enabled: Boolean(user),
  });

  const appsQuery = useQuery({
    queryKey: ["applications", search, category, status, method],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (category !== "all") qs.set("category", category);
      if (status !== "all") qs.set("status", status);
      if (method !== "all") qs.set("integration_method", method);
      return apiRequest<{ data: PortalApplication[] }>(`/applications?${qs.toString()}`).then(
        (r) => r.data
      );
    },
    enabled: Boolean(user),
  });

  const favMutation = useMutation({
    mutationFn: (app: PortalApplication) =>
      apiRequest(`/applications/${app.id}/favourite`, {
        method: app.is_favourite ? "DELETE" : "POST",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["favourites"] });
    },
  });

  const handleLaunch = async (app: PortalApplication) => {
    setLaunchingId(app.id);
    try {
      const res = await apiRequest<{
        data: { launch_url: string; notice: string };
      }>(`/applications/${app.id}/launch`, { method: "POST" });
      notify({ tone: "info", title: `Launching ${app.acronym}`, description: res.data.notice });
      window.open(res.data.launch_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      notify({
        tone: "error",
        title: "Launch Denied",
        description: err instanceof ApiError ? err.message : "Unable to open application.",
      });
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <PortalShell
      title="Application Catalogue"
      subtitle="All Nigeria Immigration Service applications you are authorised to access."
    >
      <Card className="mb-6 p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A70]" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, acronym..."
              aria-label="Search applications"
              className="pl-9"
            />
          </div>

          <NativeSelect
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            {dashboardQuery.data?.categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </NativeSelect>

          <NativeSelect
            aria-label="Filter by operational status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="operational">Operational</option>
            <option value="degraded">Degraded</option>
            <option value="unavailable">Unavailable</option>
            <option value="maintenance">Maintenance</option>
            <option value="integration_pending">Integration Pending</option>
            <option value="not_monitored">Not Monitored</option>
          </NativeSelect>

          <NativeSelect
            aria-label="Filter by integration method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="all">All Integration Methods</option>
            <option value="oidc">OIDC Federated SSO</option>
            <option value="saml">SAML 2.0 Federated</option>
            <option value="api">REST API Connector</option>
            <option value="legacy_adapter">Legacy Adapter</option>
            <option value="external_controlled">External Controlled</option>
            <option value="local_secure_network">Secure Local Network</option>
          </NativeSelect>
        </div>
      </Card>

      {appsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <Card key={k} className="h-56 animate-pulse bg-[#EEF3EF]" />
          ))}
        </div>
      ) : (appsQuery.data ?? []).length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-[#123B27]">No matching applications found.</p>
          <p className="mt-1 text-xs text-[#53665A]">
            Adjust your filters or request access to additional NIS systems via your Directorate
            Administrator.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(appsQuery.data ?? []).map((app) => (
            <ApplicationCard
              key={app.id}
              application={app}
              onLaunch={handleLaunch}
              onToggleFavourite={(a) => favMutation.mutate(a)}
              isLaunching={launchingId === app.id}
            />
          ))}
        </div>
      )}
    </PortalShell>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F9F7]" />}>
      <ApplicationsCatalogueInner />
    </Suspense>
  );
}
