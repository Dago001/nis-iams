"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, PowerOff, Search, ShieldCheck } from "lucide-react";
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
  Textarea,
} from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { createApplicationSchema, type CreateApplicationFormValues } from "@/lib/schemas";
import { INTEGRATION_METHOD_LABELS, STATUS_META, cn } from "@/lib/utils";
import type { CategorySummary, PaginationMeta, PortalApplication } from "@/types/nis";

export default function AdminApplicationsPage() {
  const { user, hasPermission, notify } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [open, setOpen] = React.useState(false);

  const canManage = hasPermission("applications.manage");

  const appsQuery = useQuery({
    queryKey: ["admin-applications", search, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ per_page: "50" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      return apiRequest<{ data: PortalApplication[]; meta: PaginationMeta }>(
        `/admin/applications?${qs.toString()}`
      );
    },
    enabled: Boolean(user && hasPermission("applications.view")),
  });

  const categoriesQuery = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () =>
      apiRequest<{ data: CategorySummary[] }>("/admin/categories").then((r) => r.data),
    enabled: Boolean(user && hasPermission("applications.view")),
  });

  const form = useForm<CreateApplicationFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(createApplicationSchema) as any,
    defaultValues: {
      name: "",
      acronym: "",
      description: "",
      category_id: 1,
      application_url: "https://",
      application_type: "web",
      hosting_environment: "on_premise_hq",
      integration_method: "oidc",
      auth_protocol: "oidc",
      api_base_url: "",
      application_owner: "",
      technical_administrator: "",
      support_contact: "",
      deployment_environment: "production",
      sso_enabled: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateApplicationFormValues) =>
      apiRequest("/admin/applications", {
        method: "POST",
        body: {
          ...values,
          api_base_url: values.api_base_url || null,
        },
      }),
    onSuccess: () => {
      setOpen(false);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ["admin-applications"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      notify({
        tone: "success",
        title: "Application Registered",
        description: "New application starts as Integration Pending until an integration health probe passes.",
      });
    },
    onError: (err) => {
      notify({ tone: "error", title: "Registration Failed", description: err instanceof ApiError ? err.message : "Failed." });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest(`/admin/applications/${id}/deactivate`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-applications"] });
      notify({ tone: "info", title: "Application Deactivated" });
    },
  });

  const apps = appsQuery.data?.data ?? [];

  return (
    <PortalShell
      title="Enterprise Application Registry"
      subtitle="Register and govern independently operated NIS applications without source code modifications."
      actions={
        canManage ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="primary" size="sm">
                <Plus className="h-4 w-4" />
                Register Application
              </Button>
            </DialogTrigger>
            <DialogContent
              title="Register NIS Application"
              description="Newly registered applications start in Integration Pending status until health monitoring is verified."
            >
              <form
                onSubmit={form.handleSubmit((v) => createMutation.mutate(v))}
                className="grid gap-3.5 sm:grid-cols-2"
              >
                <div>
                  <Label htmlFor="app_name">Application Name</Label>
                  <Input id="app_name" className="mt-1" {...form.register("name")} />
                  {form.formState.errors.name && <p className="mt-1 text-xs text-red-700">{form.formState.errors.name.message}</p>}
                </div>
                <div>
                  <Label htmlFor="app_acronym">Acronym</Label>
                  <Input id="app_acronym" className="mt-1 uppercase" placeholder="e.g. e-VISA" {...form.register("acronym")} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="app_desc">Description</Label>
                  <Textarea id="app_desc" className="mt-1" {...form.register("description")} />
                </div>
                <div>
                  <Label htmlFor="app_cat">Category</Label>
                  <NativeSelect id="app_cat" className="mt-1" {...form.register("category_id")}>
                    {(categoriesQuery.data ?? []).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="app_url">Application URL</Label>
                  <Input id="app_url" type="url" className="mt-1" {...form.register("application_url")} />
                </div>
                <div>
                  <Label htmlFor="app_method">Integration Method</Label>
                  <NativeSelect id="app_method" className="mt-1" {...form.register("integration_method")}>
                    <option value="oidc">OIDC-Integrated</option>
                    <option value="saml">SAML-Integrated</option>
                    <option value="api">API-Integrated</option>
                    <option value="legacy_adapter">Legacy Adapter</option>
                    <option value="external_controlled">External Controlled</option>
                    <option value="local_secure_network">Locally Hosted Secure Network</option>
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="app_proto">Auth Protocol</Label>
                  <NativeSelect id="app_proto" className="mt-1" {...form.register("auth_protocol")}>
                    <option value="oidc">OIDC</option>
                    <option value="saml2">SAML 2.0</option>
                    <option value="oauth2">OAuth 2.0</option>
                    <option value="api_key">API Key</option>
                    <option value="mtls">Mutual TLS</option>
                    <option value="legacy_adapter">Legacy Adapter</option>
                    <option value="none">None / Independent</option>
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="app_host">Hosting Environment</Label>
                  <NativeSelect id="app_host" className="mt-1" {...form.register("hosting_environment")}>
                    <option value="on_premise_hq">On-Premise HQ</option>
                    <option value="zonal_server">Zonal Server</option>
                    <option value="gov_cloud">Government Cloud</option>
                    <option value="external_managed">External Managed</option>
                    <option value="simulator">Integration Simulator</option>
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="app_env">Deployment Environment</Label>
                  <NativeSelect id="app_env" className="mt-1" {...form.register("deployment_environment")}>
                    <option value="production">Production</option>
                    <option value="staging">Staging</option>
                    <option value="testing">Testing</option>
                    <option value="development">Development</option>
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="app_owner">Application Owner</Label>
                  <Input id="app_owner" className="mt-1" {...form.register("application_owner")} />
                </div>
                <div>
                  <Label htmlFor="app_admin">Technical Administrator</Label>
                  <Input id="app_admin" className="mt-1" {...form.register("technical_administrator")} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="app_support">Support Contact</Label>
                  <Input id="app_support" className="mt-1" placeholder="support@immigration.gov.ng" {...form.register("support_contact")} />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#10241A] sm:col-span-2">
                  <input type="checkbox" className="accent-[#207027]" {...form.register("sso_enabled")} />
                  <span>Genuine OIDC/SAML/Adapter SSO federation configured and verified</span>
                </label>
                <div className="flex justify-end gap-2 sm:col-span-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                    {createMutation.isPending ? "Registering..." : "Register Application"}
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search application name, acronym, owner..."
              aria-label="Search application registry"
              className="pl-9"
            />
          </div>
          <NativeSelect
            aria-label="Filter registry by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-52"
          >
            <option value="">All Operational Statuses</option>
            <option value="operational">Operational</option>
            <option value="degraded">Degraded</option>
            <option value="unavailable">Unavailable</option>
            <option value="maintenance">Maintenance</option>
            <option value="integration_pending">Integration Pending</option>
            <option value="not_monitored">Not Monitored</option>
          </NativeSelect>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DCE4DD] bg-[#F4F8F5] text-xs font-semibold uppercase tracking-wider text-[#354B3E]">
                <th className="px-4 py-3">Application</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Integration &amp; SSO</th>
                <th className="px-4 py-3">Operational Status</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {apps.map((app) => {
                const status = STATUS_META[app.operational_status] ?? STATUS_META.not_monitored;
                return (
                  <tr key={app.id} className={cn("hover:bg-[#FAFDFB]", !app.is_active && "opacity-55")}>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#207027]">{app.acronym}</span>
                        {app.is_simulator && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            SIM
                          </span>
                        )}
                        {!app.is_active && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            INACTIVE
                          </span>
                        )}
                      </div>
                      <p className="font-medium text-[#10241A]">{app.name}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A5D52]">
                      {app.category?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-[#10241A]">
                        {INTEGRATION_METHOD_LABELS[app.integration_method]}
                      </p>
                      <p className="mt-0.5 text-[#53665A]">
                        {app.sso_enabled ? (
                          <span className="inline-flex items-center gap-1 text-[#207027]">
                            <ShieldCheck className="h-3.5 w-3.5" /> SSO Enabled
                          </span>
                        ) : (
                          "No Central SSO"
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge className={status.badgeClass}>
                        <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} />
                        {status.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#4A5D52]">{app.application_owner}</td>
                    <td className="px-4 py-3.5 text-right">
                      {canManage && app.is_active && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deactivateMutation.mutate(app.id)}
                        >
                          <PowerOff className="h-3.5 w-3.5 text-red-700" />
                          Deactivate
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </PortalShell>
  );
}
