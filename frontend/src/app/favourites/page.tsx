"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApplicationCard } from "@/components/portal/ApplicationCard";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import type { PortalApplication } from "@/types/nis";

export default function FavouritesPage() {
  const { user, notify } = useAuth();
  const queryClient = useQueryClient();

  const favQuery = useQuery({
    queryKey: ["favourites"],
    queryFn: () => apiRequest<{ data: PortalApplication[] }>("/favourites").then((r) => r.data),
    enabled: Boolean(user),
  });

  const toggleMutation = useMutation({
    mutationFn: (app: PortalApplication) =>
      apiRequest(`/applications/${app.id}/favourite`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["favourites"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({ tone: "info", title: "Removed from Favourites" });
    },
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
      title="My Favourites"
      subtitle="Quick access to your pinned Nigeria Immigration Service applications."
    >
      {(favQuery.data ?? []).length === 0 && !favQuery.isLoading ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-[#123B27]">You have not pinned any favourite applications yet.</p>
          <p className="mt-1 text-xs text-[#53665A]">
            Click the star icon on any authorised application card to pin it here.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(favQuery.data ?? []).map((app) => (
            <ApplicationCard
              key={app.id}
              application={app}
              onLaunch={handleLaunch}
              onToggleFavourite={(a) => toggleMutation.mutate(a)}
            />
          ))}
        </div>
      )}
    </PortalShell>
  );
}
