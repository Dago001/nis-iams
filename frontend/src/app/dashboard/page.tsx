"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  AppWindow,
  Bell,
  CheckCircle2,
  Megaphone,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import { ApplicationCard } from "@/components/portal/ApplicationCard";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { DashboardPayload, PortalApplication } from "@/types/nis";

export default function DashboardPage() {
  const { user, notify } = useAuth();
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [launchingId, setLaunchingId] = React.useState<number | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiRequest<{ data: DashboardPayload }>("/dashboard").then((r) => r.data),
    enabled: Boolean(user),
  });

  const favouriteMutation = useMutation({
    mutationFn: (app: PortalApplication) =>
      apiRequest(`/applications/${app.id}/favourite`, {
        method: app.is_favourite ? "DELETE" : "POST",
      }),
    onSuccess: (_data, app) => {
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["favourites"] });
      notify({
        tone: "success",
        title: app.is_favourite ? "Removed from Favourites" : "Added to Favourites",
        description: app.name,
      });
    },
    onError: (err) => {
      notify({
        tone: "error",
        title: "Could not update favourite",
        description: err instanceof ApiError ? err.message : "Please try again.",
      });
    },
  });

  const handleLaunch = async (app: PortalApplication) => {
    setLaunchingId(app.id);
    try {
      const res = await apiRequest<{
        data: { launch_url: string; sso_enabled: boolean; notice: string };
      }>(`/applications/${app.id}/launch`, { method: "POST" });

      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({
        tone: "info",
        title: `Launching ${app.acronym}`,
        description: res.data.notice,
      });
      window.open(res.data.launch_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      notify({
        tone: "error",
        title: "Application Launch Denied",
        description: err instanceof ApiError ? err.message : "Unable to launch application.",
      });
    } finally {
      setLaunchingId(null);
    }
  };

  const data = dashboardQuery.data;
  const filteredApplications = React.useMemo(() => {
    if (!data) return [];
    return data.applications.filter((app) => {
      const matchesCat =
        selectedCategory === "all" || app.category?.slug === selectedCategory;
      const q = searchTerm.trim().toLowerCase();
      const matchesQuery =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.acronym.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [data, selectedCategory, searchTerm]);

  return (
    <PortalShell
      title={`Welcome, ${user?.full_name ?? "Officer"}`}
      subtitle={
        user
          ? `${user.rank} • ${user.directorate} • ${user.formation}`
          : "NIS-IAMS Central Administrative Workspace"
      }
      actions={
        <Button variant="outline" asChild>
          <Link href="/applications">Browse Full Catalogue</Link>
        </Button>
      }
    >
      {/* Officer Profile & Security Summary Banner */}
      {user && (
        <Card className="mb-6 border-[#CFE0D2] bg-white p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#123B27] text-sm font-bold text-white">
                {user.first_name[0]}
                {user.last_name[0]}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#123B27]">
                    {user.service_number}
                  </span>
                  {user.roles.map((r) => (
                    <Badge key={r.id} className="border-[#CFE0D2] bg-[#EFF6F0] text-[#123B27]">
                      {r.name}
                    </Badge>
                  ))}
                </div>
                <p className="mt-1 text-xs text-[#4A5D52]">
                  Last Sign-In: {formatDateTime(user.last_login_at, user.preferred_timezone)} &bull;
                  Timezone: {user.preferred_timezone}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {user.mfa_enabled ? (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  MFA Active (TOTP)
                </Badge>
              ) : (
                <Button variant="secondary" size="sm" asChild>
                  <Link href="/profile#mfa">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                    <span>Enroll MFA Security</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* KPI Metrics Row */}
      <section aria-label="Operational summary" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4A5D52]">Authorised Apps</span>
            <AppWindow className="h-4 w-4 text-[#207027]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#123B27]">
            {data?.summary.authorized_applications ?? "—"}
          </p>
          <p className="mt-1 text-xs text-[#687A70]">Least-privilege assigned</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4A5D52]">Operational Now</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {data?.summary.operational_count ?? "—"}
          </p>
          <p className="mt-1 text-xs text-[#687A70]">Verified via live health probe</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4A5D52]">SSO Federated</span>
            <ShieldCheck className="h-4 w-4 text-[#207027]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#123B27]">
            {data?.summary.sso_enabled_count ?? "—"}
          </p>
          <p className="mt-1 text-xs text-[#687A70]">Keycloak OIDC / SAML</p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4A5D52]">Unread Notifications</span>
            <Bell className="h-4 w-4 text-[#123B27]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#123B27]">
            {data?.summary.unread_notifications ?? "—"}
          </p>
          <Link href="/notifications" className="mt-1 inline-block text-xs font-medium text-[#207027] hover:underline">
            View inbox &rarr;
          </Link>
        </Card>
      </section>

      {/* System Announcements */}
      {data && data.announcements.length > 0 && (
        <section aria-label="Institutional announcements" className="mb-6 space-y-2.5">
          {data.announcements.map((ann) => (
            <div
              key={ann.id}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm ${
                ann.severity === "warning"
                  ? "border-amber-200 bg-amber-50/70 text-amber-950"
                  : ann.severity === "critical"
                    ? "border-red-200 bg-red-50/80 text-red-950"
                    : "border-[#CFE0D2] bg-[#EFF6F0]/70 text-[#123B27]"
              }`}
            >
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{ann.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed opacity-90">{ann.content}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Favourites & Recently Accessed Quick Rails */}
      {data && (data.favourites.length > 0 || data.recently_accessed.length > 0) && (
        <div className="mb-8 grid gap-6 lg:grid-cols-2">
          <Card className="min-w-0 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#123B27]">
                <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
                My Favourites
              </h2>
              <Link href="/favourites" className="text-xs font-medium text-[#207027] hover:underline">
                View all
              </Link>
            </div>
            {data.favourites.length === 0 ? (
              <p className="text-xs text-[#687A70]">
                Star any authorised application below for instant access from this panel.
              </p>
            ) : (
              <div className="space-y-2">
                {data.favourites.slice(0, 4).map((app) => (
                  <div
                    key={app.id}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#E8EFE9] bg-[#FAFDFB] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#10241A]">{app.name}</p>
                      <p className="text-xs text-[#53665A]">{app.acronym}</p>
                    </div>
                    <Button size="sm" variant="secondary" className="shrink-0" onClick={() => handleLaunch(app)}>
                      Open
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="min-w-0 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#123B27]">Recently Accessed</h2>
              <Link href="/recent" className="text-xs font-medium text-[#207027] hover:underline">
                View history
              </Link>
            </div>
            {data.recently_accessed.length === 0 ? (
              <p className="text-xs text-[#687A70]">
                Applications you launch will appear here with access timestamps.
              </p>
            ) : (
              <div className="space-y-2">
                {data.recently_accessed.slice(0, 4).map((app) => (
                  <div
                    key={app.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#E8EFE9] bg-[#FAFDFB] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#10241A]">{app.name}</p>
                      <p className="text-xs text-[#53665A]">
                        Accessed {formatDateTime(app.accessed_at, user?.preferred_timezone)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => handleLaunch(app)}>
                      Re-open
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Authorised Applications Launcher Grid */}
      <section aria-label="Authorised applications">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-[#123B27]">Authorised Applications</h2>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A70]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by name or acronym..."
              aria-label="Filter dashboard applications"
              className="h-10 w-full rounded-lg border border-[#DCE4DD] bg-white pl-9 pr-3 text-sm text-[#10241A] focus:border-[#207027] focus:outline-none focus:ring-2 focus:ring-[#207027]/20"
            />
          </div>
        </div>

        {/* Category Filter Chips */}
        {data && (
          <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Application categories">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === "all"}
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === "all"
                  ? "border-[#207027] bg-[#207027] text-white"
                  : "border-[#DCE4DD] bg-white text-[#354B3E] hover:bg-[#EFF4F0]"
              }`}
            >
              All ({data.applications.length})
            </button>
            {data.categories
              .filter((c) => (c.application_count ?? 0) > 0)
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat.slug}
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selectedCategory === cat.slug
                      ? "border-[#207027] bg-[#207027] text-white"
                      : "border-[#DCE4DD] bg-white text-[#354B3E] hover:bg-[#EFF4F0]"
                  }`}
                >
                  {cat.name} ({cat.application_count})
                </button>
              ))}
          </div>
        )}

        {dashboardQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((k) => (
              <Card key={k} className="h-56 animate-pulse bg-[#EEF3EF] p-5" />
            ))}
          </div>
        ) : filteredApplications.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-medium text-[#123B27]">
              No authorised applications match your current filter.
            </p>
            <p className="mt-1 text-xs text-[#53665A]">
              Try clearing your search filter or contact your Directorate Administrator if you
              require access to another NIS application.
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredApplications.map((app) => (
              <ApplicationCard
                key={app.id}
                application={app}
                onLaunch={handleLaunch}
                onToggleFavourite={(a) => favouriteMutation.mutate(a)}
                isLaunching={launchingId === app.id}
              />
            ))}
          </div>
        )}
      </section>
    </PortalShell>
  );
}
