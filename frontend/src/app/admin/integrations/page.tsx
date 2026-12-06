"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Play, Plug, RefreshCw } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  Input,
  Label,
  NativeSelect,
} from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { IntegrationEventItem, IntegrationRecord } from "@/types/nis";

export default function AdminIntegrationsPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();
  const [testingId, setTestingId] = React.useState<number | null>(null);
  const [credTarget, setCredTarget] = React.useState<IntegrationRecord | null>(null);
  const [credName, setCredName] = React.useState("");
  const [credType, setCredType] = React.useState<"api_key" | "client_secret" | "certificate" | "webhook_secret">("api_key");
  const [credSecret, setCredSecret] = React.useState("");

  const canManage = hasPermission("integrations.manage");

  const integrationsQuery = useQuery({
    queryKey: ["admin-integrations"],
    queryFn: () =>
      apiRequest<{ data: IntegrationRecord[] }>("/admin/integrations").then((r) => r.data),
    enabled: Boolean(user && hasPermission("integrations.view")),
  });

  const eventsQuery = useQuery({
    queryKey: ["admin-integration-events"],
    queryFn: () =>
      apiRequest<{ data: IntegrationEventItem[] }>("/admin/integrations/events").then((r) => r.data),
    enabled: Boolean(user && hasPermission("integrations.view")),
  });

  const handleTest = async (int: IntegrationRecord) => {
    setTestingId(int.id);
    try {
      const res = await apiRequest<{
        data: { ok: boolean; status: string; latency_ms: number; message: string };
      }>(`/admin/integrations/${int.id}/test`, { method: "POST" });

      void queryClient.invalidateQueries({ queryKey: ["admin-integrations"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-integration-events"] });
      notify({
        tone: res.data.ok ? "success" : "error",
        title: `Connection Test: ${res.data.status.toUpperCase()} (${res.data.latency_ms}ms)`,
        description: res.data.message,
      });
    } catch (err) {
      notify({
        tone: "error",
        title: "Test Execution Error",
        description: err instanceof ApiError ? err.message : "Could not run test.",
      });
    } finally {
      setTestingId(null);
    }
  };

  const rotateMutation = useMutation({
    mutationFn: () => {
      if (!credTarget) throw new Error("Missing target");
      return apiRequest(`/admin/integrations/${credTarget.id}/credentials`, {
        method: "POST",
        body: {
          credential_name: credName.trim(),
          credential_type: credType,
          secret_value: credSecret,
        },
      });
    },
    onSuccess: () => {
      setCredTarget(null);
      setCredName("");
      setCredSecret("");
      void queryClient.invalidateQueries({ queryKey: ["admin-integrations"] });
      notify({
        tone: "success",
        title: "Credential Stored & Encrypted",
        description: "Secret stored with AES-256 encryption and never exposed in API responses.",
      });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Credential Update Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  return (
    <PortalShell
      title="Integration Engine Management"
      subtitle="Configure OIDC, SAML 2.0, REST API and legacy adapters with SSRF allowlists, encrypted secrets, circuit breakers and live tests."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["admin-integrations"] });
            void queryClient.invalidateQueries({ queryKey: ["admin-integration-events"] });
          }}
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      }
    >
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        {(integrationsQuery.data ?? []).map((int) => (
          <Card key={int.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EFF6F0] text-[#207027]">
                  <Plug className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#207027]">
                      {int.application?.acronym}
                    </span>
                    <Badge className="border-[#DCE4DD] bg-[#F7F9F7] uppercase text-[#123B27]">
                      {int.adapter_type.replace("_", " ")}
                    </Badge>
                  </div>
                  <h2 className="text-sm font-semibold text-[#10241A]">
                    {int.application?.name}
                  </h2>
                </div>
              </div>

              <Badge
                className={
                  int.circuit_state === "closed"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-800"
                }
              >
                Circuit: {int.circuit_state}
              </Badge>
            </div>

            <dl className="mt-4 grid gap-2.5 border-t border-[#EDF2EE] pt-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[#687A70]">Endpoint URL</dt>
                <dd className="mt-0.5 truncate font-mono text-[#10241A]">{int.endpoint_url}</dd>
              </div>
              <div>
                <dt className="text-[#687A70]">Health Check URL</dt>
                <dd className="mt-0.5 truncate font-mono text-[#10241A]">
                  {int.health_check_url || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#687A70]">Policy</dt>
                <dd className="mt-0.5 text-[#10241A]">
                  Timeout {int.timeout_seconds}s &bull; Retries {int.retry_max_attempts}x &bull;{" "}
                  {int.rate_limit_per_minute} req/min
                </dd>
              </div>
              <div>
                <dt className="text-[#687A70]">Last Test Result</dt>
                <dd className="mt-0.5 text-[#10241A]">
                  {int.last_test_status ? `${int.last_test_status.toUpperCase()} — ` : ""}
                  {formatDateTime(int.last_tested_at, user?.preferred_timezone)}
                </dd>
              </div>
            </dl>

            {int.last_test_message && (
              <p className="mt-3 rounded-lg bg-[#F7F9F7] px-3 py-2 text-xs text-[#354B3E]">
                {int.last_test_message}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF2EE] pt-4">
              <span className="text-xs text-[#687A70]">
                Stored Credentials: {(int.credentials ?? []).length}
              </span>
              {canManage && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setCredTarget(int)}>
                    <KeyRound className="h-3.5 w-3.5" />
                    Rotate Credential
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleTest(int)}
                    disabled={testingId === int.id}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {testingId === int.id ? "Testing..." : "Test Connection"}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Integration Event Logs */}
      <h2 className="mb-3 text-base font-semibold text-[#123B27]">Recent Integration Events</h2>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DD] bg-[#F4F8F5] font-semibold uppercase tracking-wider text-[#354B3E]">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Application</th>
                <th className="px-4 py-3">Event Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">HTTP / Latency</th>
                <th className="px-4 py-3">Correlation ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {(eventsQuery.data ?? []).slice(0, 25).map((ev) => (
                <tr key={ev.id} className="hover:bg-[#FAFDFB]">
                  <td className="px-4 py-3 text-[#4A5D52]">
                    {formatDateTime(ev.created_at, user?.preferred_timezone)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#123B27]">
                    {ev.integration?.application?.acronym ?? `#${ev.integration_id}`}
                  </td>
                  <td className="px-4 py-3 font-mono">{ev.event_type}</td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        ev.status === "succeeded"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-red-200 bg-red-50 text-red-800"
                      }
                    >
                      {ev.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {ev.http_status ?? "—"} {ev.latency_ms !== null ? `• ${ev.latency_ms}ms` : ""}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#687A70]">
                    {ev.correlation_id.slice(0, 13)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={Boolean(credTarget)} onOpenChange={(o) => !o && setCredTarget(null)}>
        <DialogContent
          title={`Rotate Credential — ${credTarget?.application?.acronym ?? ""}`}
          description="Credentials are encrypted at rest with AES-256 and never returned in API responses or logs."
        >
          <div className="space-y-4">
            <div>
              <Label htmlFor="cred_name">Credential Name</Label>
              <Input id="cred_name" value={credName} onChange={(e) => setCredName(e.target.value)} placeholder="e.g. primary_api_key" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="cred_type">Credential Type</Label>
              <NativeSelect
                id="cred_type"
                value={credType}
                onChange={(e) => setCredType(e.target.value as typeof credType)}
                className="mt-1"
              >
                <option value="api_key">API Key / Bearer Token</option>
                <option value="client_secret">OIDC Client Secret</option>
                <option value="webhook_secret">HMAC Webhook Signing Secret</option>
                <option value="certificate">Mutual TLS Certificate Reference</option>
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="cred_secret">Secret Value (min 8 characters)</Label>
              <Input
                id="cred_secret"
                type="password"
                value={credSecret}
                onChange={(e) => setCredSecret(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCredTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!credName.trim() || credSecret.length < 8 || rotateMutation.isPending}
                onClick={() => rotateMutation.mutate()}
              >
                Encrypt &amp; Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PortalShell>
  );
}
