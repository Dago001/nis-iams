"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { NotificationItem } from "@/types/nis";

export default function NotificationsPage() {
  const { user, notify } = useAuth();
  const queryClient = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      apiRequest<{ data: NotificationItem[]; meta: { unread_count: number } }>("/notifications"),
    enabled: Boolean(user),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest("/notifications/read-all", { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({ tone: "success", title: "All notifications marked as read" });
    },
  });

  const items = notifQuery.data?.data ?? [];

  return (
    <PortalShell
      title="Notifications"
      subtitle="System announcements, maintenance notices and authorised operational alerts."
      actions={
        items.some((n) => !n.read_at) ? (
          <Button variant="outline" size="sm" onClick={() => markAllMutation.mutate()}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        ) : undefined
      }
    >
      {items.length === 0 && !notifQuery.isLoading ? (
        <Card className="p-8 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#687A70]" />
          <p className="mt-3 text-sm font-medium text-[#123B27]">Your notification inbox is clear.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className={`p-5 ${!item.read_at ? "border-l-4 border-l-[#207027] bg-white" : "bg-[#FAFDFB]"}`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className={
                        item.severity === "critical"
                          ? "border-red-200 bg-red-50 text-red-800"
                          : item.severity === "warning"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-[#CFE0D2] bg-[#EFF6F0] text-[#123B27]"
                      }
                    >
                      {item.type.replace(/_/g, " ")}
                    </Badge>
                    {!item.read_at && (
                      <span className="text-xs font-semibold text-[#207027]">Unread</span>
                    )}
                    <span className="text-xs text-[#687A70]">
                      {formatDateTime(item.created_at, user?.preferred_timezone)}
                    </span>
                  </div>
                  <h2 className="mt-2 text-sm font-semibold text-[#10241A]">{item.title}</h2>
                  <p className="mt-1 text-sm text-[#4A5D52]">{item.message}</p>
                </div>

                {!item.read_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => markReadMutation.mutate(item.id)}
                  >
                    Mark Read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
