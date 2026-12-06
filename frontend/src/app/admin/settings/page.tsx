"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Save } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Button, Card, Input, Label, NativeSelect, Textarea } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import type { AnnouncementItem, SystemSettingItem } from "@/types/nis";

export default function AdminSettingsPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();
  const canManage = hasPermission("settings.manage");

  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [annTitle, setAnnTitle] = React.useState("");
  const [annContent, setAnnContent] = React.useState("");
  const [annSeverity, setAnnSeverity] = React.useState<"info" | "warning" | "critical">("info");

  const settingsQuery = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () =>
      apiRequest<{
        data: { settings: SystemSettingItem[]; announcements: AnnouncementItem[] };
      }>("/admin/settings").then((r) => r.data),
    enabled: Boolean(user && hasPermission("settings.view")),
  });

  const settings = settingsQuery.data?.settings ?? [];

  const getSettingValue = (s: SystemSettingItem): string =>
    drafts[s.key] ?? String(s.raw_value ?? s.value ?? "");

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      apiRequest("/admin/settings", {
        method: "PATCH",
        body: {
          settings: settings
            .filter((s) => !s.is_sensitive)
            .map((s) => ({ key: s.key, value: getSettingValue(s) })),
        },
      }),
    onSuccess: () => {
      setDrafts({});
      void queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
      notify({ tone: "success", title: "System Configuration Saved" });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Update Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const publishAnnouncementMutation = useMutation({
    mutationFn: () =>
      apiRequest("/admin/announcements", {
        method: "POST",
        body: {
          title: annTitle.trim(),
          content: annContent.trim(),
          severity: annSeverity,
          is_pinned: true,
        },
      }),
    onSuccess: () => {
      setAnnTitle("");
      setAnnContent("");
      void queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({ tone: "success", title: "Institutional Announcement Published" });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Publish Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  return (
    <PortalShell
      title="Security & System Configuration"
      subtitle="Manage session timeouts, MFA governance policies, monitoring intervals, and institutional announcements."
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#123B27]">Platform &amp; Security Settings</h2>
            {canManage && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => saveSettingsMutation.mutate()}
                disabled={saveSettingsMutation.isPending}
              >
                <Save className="h-4 w-4" />
                {saveSettingsMutation.isPending ? "Saving..." : "Save All Changes"}
              </Button>
            )}
          </div>

          <div className="space-y-4">
            {settings.map((s) => (
              <div key={s.key} className="grid gap-1.5 border-b border-[#EDF2EE] pb-4 sm:grid-cols-5 sm:items-center">
                <div className="sm:col-span-3">
                  <Label htmlFor={`set_${s.key}`}>{s.key.replace(/_/g, " ")}</Label>
                  {s.description && <p className="text-xs text-[#53665A]">{s.description}</p>}
                </div>
                <div className="sm:col-span-2">
                  <Input
                    id={`set_${s.key}`}
                    value={s.is_sensitive ? "••••••••" : getSettingValue(s)}
                    disabled={!canManage || s.is_sensitive}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [s.key]: e.target.value }))}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 text-[#123B27]">
            <Megaphone className="h-5 w-5 text-[#207027]" />
            <h2 className="text-base font-semibold">Publish Announcement</h2>
          </div>
          <p className="mt-1 text-xs text-[#53665A]">
            Broadcast official circulars or maintenance notices to the officer dashboard.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <Label htmlFor="ann_title">Headline</Label>
              <Input
                id="ann_title"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                disabled={!canManage}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="ann_sev">Severity</Label>
              <NativeSelect
                id="ann_sev"
                value={annSeverity}
                disabled={!canManage}
                onChange={(e) => setAnnSeverity(e.target.value as typeof annSeverity)}
                className="mt-1"
              >
                <option value="info">Information</option>
                <option value="warning">Advisory / Maintenance</option>
                <option value="critical">Critical Security Notice</option>
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="ann_content">Message</Label>
              <Textarea
                id="ann_content"
                value={annContent}
                disabled={!canManage}
                onChange={(e) => setAnnContent(e.target.value)}
                className="mt-1"
              />
            </div>
            {canManage && (
              <Button
                variant="forest"
                className="w-full"
                disabled={!annTitle.trim() || !annContent.trim() || publishAnnouncementMutation.isPending}
                onClick={() => publishAnnouncementMutation.mutate()}
              >
                Publish to Dashboard
              </Button>
            )}
          </div>
        </Card>
      </div>
    </PortalShell>
  );
}
