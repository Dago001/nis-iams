"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Laptop, ShieldCheck, Trash2 } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card, Input, Label, NativeSelect } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { SessionInfo } from "@/types/nis";

export default function ProfilePage() {
  const { user, refreshSession, notify } = useAuth();
  const queryClient = useQueryClient();

  const [timezoneOverride, setTimezone] = React.useState<string | null>(null);
  const [compactOverride, setCompactView] = React.useState<boolean | null>(null);
  const [emailAlertsOverride, setEmailAlerts] = React.useState<boolean | null>(null);

  const timezone = timezoneOverride ?? user?.preferred_timezone ?? "Africa/Lagos";
  const compactView = compactOverride ?? Boolean(user?.preferences?.compact_view);
  const emailAlerts = emailAlertsOverride ?? (user?.preferences?.email_alerts !== false);

  const [mfaSetup, setMfaSetup] = React.useState<{
    secret: string;
    provisioning_uri: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = React.useState("");

  const sessionsQuery = useQuery({
    queryKey: ["profile-sessions"],
    queryFn: () => apiRequest<{ data: SessionInfo[] }>("/profile/sessions").then((r) => r.data),
    enabled: Boolean(user),
  });

  const savePrefsMutation = useMutation({
    mutationFn: () =>
      apiRequest("/profile/preferences", {
        method: "PATCH",
        body: {
          preferred_timezone: timezone,
          preferences: { compact_view: compactView, email_alerts: emailAlerts },
        },
      }),
    onSuccess: async () => {
      await refreshSession();
      notify({ tone: "success", title: "Preferences Saved", description: "Display timezone and notification settings updated." });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Save Failed", description: err instanceof ApiError ? err.message : "Could not save preferences." });
    },
  });

  const startMfaMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ data: { secret: string; provisioning_uri: string } }>("/auth/mfa/enroll", {
        method: "POST",
      }).then((r) => r.data),
    onSuccess: (data) => {
      setMfaSetup(data);
    },
  });

  const confirmMfaMutation = useMutation({
    mutationFn: () =>
      apiRequest("/auth/mfa/confirm", {
        method: "POST",
        body: { code: mfaCode.trim() },
      }),
    onSuccess: async () => {
      setMfaSetup(null);
      setMfaCode("");
      await refreshSession();
      notify({ tone: "success", title: "MFA Activated", description: "TOTP Multi-Factor Authentication is now enabled." });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Verification Failed", description: err instanceof ApiError ? err.message : "Invalid TOTP code." });
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: number) =>
      apiRequest(`/profile/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["profile-sessions"] });
      notify({ tone: "info", title: "Session Revoked" });
    },
  });

  return (
    <PortalShell
      title="My Profile & Security Settings"
      subtitle="Officer identity metadata synchronised from Keycloak, personal preferences, MFA enrollment, and active sessions."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Authoritative Identity Profile */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-[#123B27]">Officer Identity Record</h2>
          <p className="mt-1 text-xs text-[#53665A]">
            Core identity fields are authoritative from the NIS Identity Provider and read-only here.
          </p>
          {user && (
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-[#687A70]">NIS Service Number</dt>
                <dd className="mt-1 font-mono text-sm font-bold text-[#123B27]">{user.service_number}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#687A70]">Full Name</dt>
                <dd className="mt-1 text-sm font-medium text-[#10241A]">{user.full_name}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#687A70]">Rank</dt>
                <dd className="mt-1 text-sm text-[#10241A]">{user.rank}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#687A70]">Official Email</dt>
                <dd className="mt-1 text-sm text-[#10241A]">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#687A70]">Directorate</dt>
                <dd className="mt-1 text-sm text-[#10241A]">{user.directorate}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#687A70]">Formation / Command</dt>
                <dd className="mt-1 text-sm text-[#10241A]">{user.formation}</dd>
              </div>
            </dl>
          )}
        </Card>

        {/* Display Preferences */}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-[#123B27]">Portal Preferences</h2>
          <p className="mt-1 text-xs text-[#53665A]">
            All event timestamps are stored in UTC and converted to your selected display timezone.
          </p>
          <div className="mt-4 space-y-4">
            <div>
              <Label htmlFor="pref_tz">Display Timezone</Label>
              <NativeSelect
                id="pref_tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1.5"
              >
                <option value="Africa/Lagos">Africa/Lagos (WAT, UTC+1)</option>
                <option value="UTC">UTC (Coordinated Universal Time)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="America/New_York">America/New_York (EST/EDT)</option>
              </NativeSelect>
            </div>

            <label className="flex items-center gap-3 text-sm text-[#10241A]">
              <input
                type="checkbox"
                checked={compactView}
                onChange={(e) => setCompactView(e.target.checked)}
                className="h-4 w-4 rounded border-[#CED9D0] accent-[#207027]"
              />
              <span>Prefer compact application card spacing</span>
            </label>

            <label className="flex items-center gap-3 text-sm text-[#10241A]">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="h-4 w-4 rounded border-[#CED9D0] accent-[#207027]"
              />
              <span>Receive institutional security and maintenance alerts</span>
            </label>

            <Button
              variant="primary"
              onClick={() => savePrefsMutation.mutate()}
              disabled={savePrefsMutation.isPending}
            >
              {savePrefsMutation.isPending ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </Card>

        {/* Multi-Factor Authentication (TOTP) */}
        <Card id="mfa" className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#207027]" />
              <h2 className="text-base font-semibold text-[#123B27]">
                Multi-Factor Authentication (TOTP)
              </h2>
            </div>
            {user?.mfa_enabled ? (
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Active
              </Badge>
            ) : (
              <Badge className="border-amber-200 bg-amber-50 text-amber-800">Not Enrolled</Badge>
            )}
          </div>

          <p className="mt-2 text-sm text-[#4A5D52]">
            Protect your NIS Service Number account with a time-based 6-digit authenticator code
            (Google Authenticator, Microsoft Authenticator, or FreeOTP).
          </p>

          {!mfaSetup ? (
            <Button
              variant={user?.mfa_enabled ? "outline" : "primary"}
              className="mt-4"
              onClick={() => startMfaMutation.mutate()}
              disabled={startMfaMutation.isPending}
            >
              {user?.mfa_enabled ? "Re-enroll Authenticator Secret" : "Begin MFA Enrollment"}
            </Button>
          ) : (
            <div className="mt-4 space-y-3 rounded-xl border border-[#CFE0D2] bg-[#F7F9F7] p-4">
              <div>
                <p className="text-xs font-semibold text-[#123B27]">
                  Step 1: Add this Base32 Secret Key to your Authenticator App
                </p>
                <p className="mt-1 select-all break-all rounded-md border border-[#DCE4DD] bg-white px-3 py-2 font-mono text-xs text-[#123B27]">
                  {mfaSetup.secret}
                </p>
                <p className="mt-1.5 break-all text-[11px] text-[#53665A]">
                  URI: <span className="font-mono">{mfaSetup.provisioning_uri}</span>
                </p>
              </div>
              <div>
                <Label htmlFor="mfa_confirm_code">Step 2: Enter Generated 6-Digit Code</Label>
                <div className="mt-1.5 flex gap-2">
                  <Input
                    id="mfa_confirm_code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    className="max-w-[160px] font-mono"
                  />
                  <Button
                    variant="primary"
                    onClick={() => confirmMfaMutation.mutate()}
                    disabled={confirmMfaMutation.isPending || mfaCode.length !== 6}
                  >
                    Confirm &amp; Enable
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Active Sessions */}
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <Laptop className="h-5 w-5 text-[#207027]" />
            <h2 className="text-base font-semibold text-[#123B27]">Active Sessions</h2>
          </div>
          <p className="mt-1 text-xs text-[#53665A]">
            Review active sessions tied to your account and revoke any unrecognised device immediately.
          </p>

          <div className="mt-4 space-y-2.5">
            {(sessionsQuery.data ?? []).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#E6EEE8] bg-[#FAFDFB] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#123B27]">
                      {s.ip_address || "127.0.0.1"}
                    </span>
                    {s.is_current && (
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                        Current Session
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-[#53665A]">
                    {s.user_agent || "Browser Session"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#687A70]">
                    Expires {formatDateTime(s.expires_at, user?.preferred_timezone)}
                  </p>
                </div>
                {!s.is_current && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => revokeSessionMutation.mutate(s.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-700" />
                    Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </PortalShell>
  );
}
