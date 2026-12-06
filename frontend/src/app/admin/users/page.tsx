"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus, Search, ShieldOff, UserCheck, UserX } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { useAuth } from "@/components/providers/AppProviders";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogTrigger,
  Input,
  Label,
  NativeSelect,
} from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { createOfficerSchema, type CreateOfficerFormValues } from "@/lib/schemas";
import type { OfficerUser, PaginationMeta, PortalApplication, RoleSummary } from "@/types/nis";

export default function AdminUsersPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedRoleIds, setSelectedRoleIds] = React.useState<number[]>([]);
  const [assignTarget, setAssignTarget] = React.useState<OfficerUser | null>(null);
  const [selectedAppId, setSelectedAppId] = React.useState<string>("");
  const [selectedAccessLevel, setSelectedAccessLevel] = React.useState<string>("launch");

  const canManage = hasPermission("users.manage");
  const canManageSecurity = hasPermission("security.manage");
  const canManageAccess = hasPermission("access.manage");

  const usersQuery = useQuery({
    queryKey: ["admin-users", search, statusFilter, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), per_page: "15" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      return apiRequest<{ data: OfficerUser[]; meta: PaginationMeta }>(`/admin/users?${qs.toString()}`);
    },
    enabled: Boolean(user && hasPermission("users.view")),
  });

  const rolesQuery = useQuery({
    queryKey: ["admin-roles-list"],
    queryFn: () =>
      apiRequest<{ data: { roles: RoleSummary[] } }>("/admin/roles").then((r) => r.data.roles),
    enabled: Boolean(user && hasPermission("roles.view")),
  });

  const appsQuery = useQuery({
    queryKey: ["admin-apps-brief"],
    queryFn: () =>
      apiRequest<{ data: PortalApplication[] }>("/admin/applications?per_page=100").then(
        (r) => r.data
      ),
    enabled: Boolean(user && canManageAccess),
  });

  const createForm = useForm<CreateOfficerFormValues>({
    resolver: zodResolver(createOfficerSchema),
    defaultValues: {
      service_number: "",
      first_name: "",
      last_name: "",
      email: "",
      directorate: "Passport & Other Travel Documents",
      formation: "Service Headquarters, Abuja",
      rank: "Superintendent of Immigration (SI)",
      role_ids: [],
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateOfficerFormValues) =>
      apiRequest("/admin/users", { method: "POST", body: values }),
    onSuccess: () => {
      setCreateOpen(false);
      createForm.reset();
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      notify({ tone: "success", title: "Officer Provisioned", description: "Account created and recorded in audit log." });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Provisioning Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const suspendMutation = useMutation({
    mutationFn: (target: OfficerUser) =>
      apiRequest(`/admin/users/${target.id}/suspend`, {
        method: "POST",
        body: { reason: "Suspended via NIS-IAMS Administrative Console." },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      notify({ tone: "info", title: "Officer Suspended", description: "All active sessions have been revoked immediately." });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Action Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: (target: OfficerUser) =>
      apiRequest(`/admin/users/${target.id}/reactivate`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      notify({ tone: "success", title: "Officer Reactivated" });
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: (target: OfficerUser) =>
      apiRequest<{ data: { revoked_sessions: number } }>(`/admin/users/${target.id}/revoke-sessions`, {
        method: "POST",
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      notify({
        tone: "info",
        title: "Sessions Revoked",
        description: `${res.data.revoked_sessions} active session(s) terminated.`,
      });
    },
  });

  const assignAppMutation = useMutation({
    mutationFn: () => {
      if (!assignTarget || !selectedAppId) throw new Error("Select application");
      return apiRequest(`/admin/users/${assignTarget.id}/applications`, {
        method: "POST",
        body: {
          application_id: Number(selectedAppId),
          access_level: selectedAccessLevel,
        },
      });
    },
    onSuccess: () => {
      setAssignTarget(null);
      setSelectedAppId("");
      void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      notify({ tone: "success", title: "Application Access Assigned" });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Assignment Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const officers = usersQuery.data?.data ?? [];
  const meta = usersQuery.data?.meta;

  return (
    <PortalShell
      title="User & Access Management"
      subtitle="Provision officers by NIS Service Number, manage RBAC role assignments, assign application access, and revoke active sessions."
      actions={
        canManage ? (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Provision Officer
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Provision NIS Officer Account"
              description="Register an officer identity reference keyed by authoritative NIS Service Number."
            >
              <form
                onSubmit={createForm.handleSubmit((v) => createMutation.mutate(v))}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div>
                  <Label htmlFor="new_sn">Service No</Label>
                  <Input
                    id="new_sn"
                    inputMode="numeric"
                    pattern="[0-9]{5}"
                    maxLength={5}
                    placeholder="e.g. 01500"
                    className="mt-1 font-mono tracking-widest"
                    {...createForm.register("service_number", {
                      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 5);
                        e.target.value = digitsOnly;
                        createForm.setValue("service_number", digitsOnly, { shouldValidate: false });
                      },
                    })}
                  />
                  {createForm.formState.errors.service_number && (
                    <p className="mt-1 text-xs text-red-700">{createForm.formState.errors.service_number.message}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="new_email">Official Email</Label>
                  <Input id="new_email" type="email" placeholder="officer@immigration.gov.ng" className="mt-1" {...createForm.register("email")} />
                  {createForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-red-700">{createForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="new_fn">First Name</Label>
                  <Input id="new_fn" className="mt-1" {...createForm.register("first_name")} />
                </div>
                <div>
                  <Label htmlFor="new_ln">Last Name</Label>
                  <Input id="new_ln" className="mt-1" {...createForm.register("last_name")} />
                </div>
                <div>
                  <Label htmlFor="new_dir">Directorate</Label>
                  <Input id="new_dir" className="mt-1" {...createForm.register("directorate")} />
                </div>
                <div>
                  <Label htmlFor="new_form">Formation / Command</Label>
                  <Input id="new_form" className="mt-1" {...createForm.register("formation")} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="new_rank">Rank</Label>
                  <Input id="new_rank" className="mt-1" {...createForm.register("rank")} />
                </div>
                <div className="sm:col-span-2">
                  <Label>Assigned RBAC Roles</Label>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(rolesQuery.data ?? []).map((role) => {
                      const currentIds = createForm.getValues("role_ids");
                      const checked = selectedRoleIds.includes(role.id);
                      return (
                        <label
                          key={role.id}
                          className="flex items-center gap-2 rounded-lg border border-[#DCE4DD] px-3 py-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...currentIds, role.id]
                                : currentIds.filter((id) => id !== role.id);
                              setSelectedRoleIds(next);
                              createForm.setValue("role_ids", next, { shouldValidate: true });
                            }}
                            className="accent-[#207027]"
                          />
                          <span className="font-medium text-[#10241A]">{role.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  {createForm.formState.errors.role_ids && (
                    <p className="mt-1 text-xs text-red-700">{createForm.formState.errors.role_ids.message}</p>
                  )}
                </div>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                    {createMutation.isPending ? "Provisioning..." : "Create Officer"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        ) : undefined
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
              placeholder="Search Service Number, name, email, directorate..."
              aria-label="Search officers"
              className="pl-9"
            />
          </div>
          <NativeSelect
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="sm:w-48"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
          </NativeSelect>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DCE4DD] bg-[#F4F8F5] text-xs font-semibold uppercase tracking-wider text-[#354B3E]">
                <th className="px-4 py-3">Officer / Service No.</th>
                <th className="px-4 py-3">Directorate &amp; Formation</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {officers.map((officer) => (
                <tr key={officer.id} className="hover:bg-[#FAFDFB]">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#10241A]">
                      {officer.first_name} {officer.last_name}
                    </p>
                    <p className="font-mono text-xs text-[#207027]">{officer.service_number}</p>
                    <p className="text-xs text-[#687A70]">{officer.email}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="text-xs font-medium text-[#10241A]">{officer.directorate}</p>
                    <p className="text-xs text-[#53665A]">{officer.formation}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {officer.roles.map((r) => (
                        <Badge key={r.id} className="border-[#CFE0D2] bg-[#EFF6F0] text-[#123B27]">
                          {r.name}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge
                      className={
                        officer.status === "active"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-red-200 bg-red-50 text-red-800"
                      }
                    >
                      {officer.status}
                    </Badge>
                    <p className="mt-1 text-[11px] text-[#687A70]">
                      MFA: {officer.mfa_enabled ? "Active" : "Off"} &bull; Sessions:{" "}
                      {officer.active_sessions_count ?? 0}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {canManageAccess && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setAssignTarget(officer)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Assign App
                        </Button>
                      )}
                      {canManageSecurity && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => revokeSessionsMutation.mutate(officer)}
                          title="Revoke all active sessions"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                      {canManage && officer.id !== user?.id && (
                        officer.status === "active" ? (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => suspendMutation.mutate(officer)}
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => reactivateMutation.mutate(officer)}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Reactivate
                          </Button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {meta && meta.last_page > 1 && (
          <div className="flex items-center justify-between border-t border-[#DCE4DD] px-4 py-3 text-xs text-[#4A5D52]">
            <span>
              Page {meta.current_page} of {meta.last_page} ({meta.total} officers)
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

      {/* Direct Application Assignment Modal */}
      <Dialog open={Boolean(assignTarget)} onOpenChange={(o) => !o && setAssignTarget(null)}>
        <DialogContent
          title={`Assign Application Access — ${assignTarget?.service_number ?? ""}`}
          description="Grant explicit least-privilege access to a registered NIS application."
        >
          <div className="space-y-4">
            <div>
              <Label htmlFor="assign_app">Application</Label>
              <NativeSelect
                id="assign_app"
                value={selectedAppId}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="mt-1.5"
              >
                <option value="">Select application...</option>
                {(appsQuery.data ?? []).map((app) => (
                  <option key={app.id} value={String(app.id)}>
                    {app.acronym} — {app.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div>
              <Label htmlFor="assign_level">Access Level</Label>
              <NativeSelect
                id="assign_level"
                value={selectedAccessLevel}
                onChange={(e) => setSelectedAccessLevel(e.target.value)}
                className="mt-1.5"
              >
                <option value="launch">Launch Only</option>
                <option value="read">Read</option>
                <option value="write">Write</option>
                <option value="admin">Application Admin</option>
              </NativeSelect>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAssignTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!selectedAppId || assignAppMutation.isPending}
                onClick={() => assignAppMutation.mutate()}
              >
                Grant Access
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PortalShell>
  );
}
