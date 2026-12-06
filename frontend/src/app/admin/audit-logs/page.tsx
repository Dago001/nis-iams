"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import { Badge, Button, Card, Input, NativeSelect } from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogItem, PaginationMeta } from "@/types/nis";

export default function AdminAuditLogsPage() {
  const { user, hasPermission, notify } = useAuth();
  const [search, setSearch] = React.useState("");
  const [outcome, setOutcome] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [verifying, setVerifying] = React.useState(false);

  const logsQuery = useQuery({
    queryKey: ["admin-audit-logs", search, outcome, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), per_page: "25" });
      if (search.trim()) qs.set("search", search.trim());
      if (outcome) qs.set("outcome", outcome);
      return apiRequest<{ data: AuditLogItem[]; meta: PaginationMeta }>(
        `/admin/audit-logs?${qs.toString()}`
      );
    },
    enabled: Boolean(user && hasPermission("audit.view")),
  });

  const handleVerifyIntegrity = async () => {
    setVerifying(true);
    try {
      const res = await apiRequest<{
        data: { valid: boolean; checked: number; broken_at_id: number | null };
      }>("/admin/audit-logs/verify-integrity");

      notify({
        tone: res.data.valid ? "success" : "error",
        title: res.data.valid ? "Audit Hash Chain Verified" : "Audit Integrity Violation Detected",
        description: res.data.valid
          ? `Verified ${res.data.checked} sequential SHA-256 tamper-evident audit records.`
          : `Chain break detected at audit ID ${res.data.broken_at_id}.`,
      });
    } finally {
      setVerifying(false);
    }
  };

  const logs = logsQuery.data?.data ?? [];
  const meta = logsQuery.data?.meta;

  return (
    <PortalShell
      title="Immutable Audit Logs"
      subtitle="SHA-256 hash-chained security, authentication, authorisation and registry audit trail."
      actions={
        <Button variant="forest" size="sm" onClick={handleVerifyIntegrity} disabled={verifying}>
          <ShieldCheck className="h-4 w-4" />
          {verifying ? "Verifying Chain..." : "Verify SHA-256 Integrity"}
        </Button>
      }
    >
      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A70]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by Service Number, action, resource, IP..."
              aria-label="Search audit logs"
              className="pl-9"
            />
          </div>
          <NativeSelect
            aria-label="Filter by outcome"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              setPage(1);
            }}
            className="sm:w-44"
          >
            <option value="">All Outcomes</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
            <option value="denied">Denied</option>
          </NativeSelect>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE4DD] bg-[#F4F8F5] font-semibold uppercase tracking-wider text-[#354B3E]">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor Service No.</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">IP &amp; Chain Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {logs.map((row) => (
                <tr key={row.id} className="hover:bg-[#FAFDFB]">
                  <td className="px-4 py-3 text-[#4A5D52]">
                    {formatDateTime(row.occurred_at, user?.preferred_timezone)}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#123B27]">
                    {row.actor_service_number || "SYSTEM"}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#10241A]">{row.action}</td>
                  <td className="px-4 py-3 text-[#4A5D52]">
                    {row.resource_type ? `${row.resource_type} #${row.resource_id ?? ""}` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        row.outcome === "success"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : row.outcome === "denied"
                            ? "border-amber-200 bg-amber-50 text-amber-900"
                            : "border-red-200 bg-red-50 text-red-800"
                      }
                    >
                      {row.outcome}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#687A70]">
                    {row.ip_address || "—"} &bull; {row.entry_hash.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {meta && meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t border-[#DCE4DD] px-4 py-3 text-xs text-[#4A5D52]">
            <span>
              Page {meta.current_page} of {meta.last_page} ({meta.total} audit events)
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </PortalShell>
  );
}
