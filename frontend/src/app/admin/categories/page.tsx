"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { CategoryIcon } from "@/components/brand/NisEmblem";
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
import type { CategorySummary } from "@/types/nis";

export default function AdminCategoriesPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [icon, setIcon] = React.useState("Layers");

  const canManage = hasPermission("applications.manage");

  const query = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => apiRequest<{ data: CategorySummary[] }>("/admin/categories").then((r) => r.data),
    enabled: Boolean(user && hasPermission("applications.view")),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest("/admin/categories", {
        method: "POST",
        body: { name: name.trim(), description: description.trim() || null, icon },
      }),
    onSuccess: () => {
      setOpen(false);
      setName("");
      setDescription("");
      void queryClient.invalidateQueries({ queryKey: ["admin-categories"] });
      notify({ tone: "success", title: "Category Created" });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Create Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (cat: CategorySummary) =>
      apiRequest(`/admin/categories/${cat.id}`, {
        method: "PATCH",
        body: { is_active: !cat.is_active },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-categories"] });
      notify({ tone: "info", title: "Category Status Updated" });
    },
  });

  return (
    <PortalShell
      title="Application Categories"
      subtitle="Configurable institutional taxonomy used across the NIS-IAMS catalogue and officer dashboard."
      actions={
        canManage ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Add Category
              </Button>
            </DialogTrigger>
            <DialogContent title="Add Application Category">
              <div className="space-y-4">
                <div>
                  <Label htmlFor="cat_name">Category Name</Label>
                  <Input id="cat_name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="cat_desc">Description</Label>
                  <Textarea id="cat_desc" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="cat_icon">Icon Token (Lucide)</Label>
                  <Input id="cat_icon" value={icon} onChange={(e) => setIcon(e.target.value)} className="mt-1" />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button variant="primary" disabled={!name.trim()} onClick={() => createMutation.mutate()}>
                    Save Category
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        ) : undefined
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(query.data ?? []).map((cat) => (
          <Card key={cat.id} className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EFF6F0] text-[#207027]">
                    <CategoryIcon iconName={cat.icon} className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[#123B27]">{cat.name}</h2>
                    <p className="text-xs text-[#687A70]">
                      {cat.applications_count ?? 0} registered apps
                    </p>
                  </div>
                </div>
                <Badge
                  className={
                    cat.is_active
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-slate-300 bg-slate-100 text-slate-700"
                  }
                >
                  {cat.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
              {cat.description && (
                <p className="mt-3 text-xs leading-relaxed text-[#4A5D52]">{cat.description}</p>
              )}
            </div>

            {canManage && (
              <div className="mt-4 border-t border-[#EDF2EE] pt-3">
                <Button variant="outline" size="sm" onClick={() => toggleMutation.mutate(cat)}>
                  {cat.is_active ? "Deactivate" : "Reactivate"}
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </PortalShell>
  );
}
