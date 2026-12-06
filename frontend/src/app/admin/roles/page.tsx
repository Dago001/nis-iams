"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Shield } from "lucide-react";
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
  Textarea,
} from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import type { PermissionItem, RoleSummary } from "@/types/nis";

export default function AdminRolesPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [level, setLevel] = React.useState("60");
  const [selectedPerms, setSelectedPerms] = React.useState<number[]>([]);

  const rolesQuery = useQuery({
    queryKey: ["admin-roles"],
    queryFn: () =>
      apiRequest<{ data: { roles: RoleSummary[]; permissions: PermissionItem[] } }>("/admin/roles").then(
        (r) => r.data
      ),
    enabled: Boolean(user && hasPermission("roles.view")),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest("/admin/roles", {
        method: "POST",
        body: {
          name: name.trim(),
          description: description.trim() || null,
          hierarchy_level: Number(level) || 60,
          permission_ids: selectedPerms,
        },
      }),
    onSuccess: () => {
      setOpen(false);
      setName("");
      setDescription("");
      setSelectedPerms([]);
      void queryClient.invalidateQueries({ queryKey: ["admin-roles"] });
      notify({ tone: "success", title: "RBAC Role Created" });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Role Creation Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const roles = rolesQuery.data?.roles ?? [];
  const permissions = rolesQuery.data?.permissions ?? [];

  return (
    <PortalShell
      title="Role & Permission Management"
      subtitle="RBAC hierarchy governing backend authorization across Nigeria Immigration Service modules."
      actions={
        hasPermission("roles.manage") ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Create Custom Role
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Create Custom RBAC Role"
              description="Define a least-privilege role with explicit backend permission grants."
            >
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <Label htmlFor="role_name">Role Name</Label>
                    <Input id="role_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Zonal ICT Coordinator" className="mt-1" />
                  </div>
                  <div>
                    <Label htmlFor="role_level">Hierarchy Level</Label>
                    <Input id="role_level" type="number" min={10} max={999} value={level} onChange={(e) => setLevel(e.target.value)} className="mt-1" />
                  </div>
                </div>
                <div>
                  <Label htmlFor="role_desc">Description</Label>
                  <Textarea id="role_desc" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Permissions ({selectedPerms.length} selected)</Label>
                  <div className="mt-2 grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
                    {permissions.map((p) => {
                      const checked = selectedPerms.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-start gap-2 rounded-lg border border-[#DCE4DD] p-2.5 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedPerms((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                              )
                            }
                            className="mt-0.5 accent-[#207027]"
                          />
                          <div>
                            <p className="font-semibold text-[#10241A]">{p.name}</p>
                            <p className="font-mono text-[10px] text-[#53665A]">{p.slug}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button variant="primary" disabled={!name.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>
                    Save Role
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        ) : undefined
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((role) => (
          <Card key={role.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6F0] text-[#207027]">
                  <Shield className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#123B27]">{role.name}</h2>
                  <p className="font-mono text-[11px] text-[#53665A]">
                    {role.slug} &bull; Level {role.hierarchy_level}
                  </p>
                </div>
              </div>
              <Badge className="border-[#DCE4DD] bg-[#F7F9F7] text-[#354B3E]">
                {role.users_count ?? 0} officers
              </Badge>
            </div>
            {role.description && (
              <p className="mt-2.5 text-xs leading-relaxed text-[#4A5D52]">{role.description}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#EDF2EE] pt-3">
              {(role.permissions ?? []).length === 0 ? (
                <span className="text-xs text-[#687A70]">Standard portal access only (zero admin permissions)</span>
              ) : (
                role.permissions?.map((perm) => (
                  <span
                    key={perm.id}
                    className="rounded bg-[#F2F6F3] px-2 py-0.5 font-mono text-[11px] text-[#123B27]"
                  >
                    {perm.slug}
                  </span>
                ))
              )}
            </div>
          </Card>
        ))}
      </div>
    </PortalShell>
  );
}
