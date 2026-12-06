"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AppWindow,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Search,
  Settings,
  Shield,
  Sliders,
  Star,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { NisEmblem } from "@/components/brand/NisEmblem";
import { useAuth } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
}

const OFFICER_NAV: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "All Applications", href: "/applications", icon: AppWindow },
  { label: "My Favourites", href: "/favourites", icon: Star },
  { label: "Recently Accessed", href: "/recent", icon: Clock },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Help & Support", href: "/support", icon: HelpCircle },
  { label: "My Profile", href: "/profile", icon: UserIcon },
];

const ADMIN_NAV: NavItem[] = [
  { label: "User Management", href: "/admin/users", icon: Users, permission: "users.view" },
  { label: "Role Management", href: "/admin/roles", icon: Shield, permission: "roles.view" },
  { label: "Application Registry", href: "/admin/applications", icon: AppWindow, permission: "applications.view" },
  { label: "App Categories", href: "/admin/categories", icon: FolderKanban, permission: "applications.view" },
  { label: "Integrations", href: "/admin/integrations", icon: Plug, permission: "integrations.view" },
  { label: "System Monitoring", href: "/admin/monitoring", icon: Activity, permission: "monitoring.view" },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: FileSearch, permission: "audit.view" },
  { label: "System Settings", href: "/admin/settings", icon: Sliders, permission: "settings.view" },
];

export function PortalShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const { user, isLoading, hasPermission, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [globalSearch, setGlobalSearch] = React.useState("");

  React.useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  const visibleAdminNav = React.useMemo(
    () => ADMIN_NAV.filter((item) => !item.permission || hasPermission(item.permission)),
    [hasPermission]
  );

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalSearch.trim();
    router.push(q ? `/applications?search=${encodeURIComponent(q)}` : "/applications");
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9F7]">
        <div className="flex flex-col items-center gap-3 text-center">
          <NisEmblem className="h-12 w-12" />
          <p className="text-sm font-medium text-[#123B27]">Verifying NIS-IAMS Officer Session...</p>
        </div>
      </div>
    );
  }

  const renderSidebarLinks = (isCollapsed: boolean) => (
    <nav aria-label="Primary navigation" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      <div>
        {!isCollapsed && (
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-emerald-200/75">
            Officer Portal
          </p>
        )}
        <ul className="space-y-1">
          {OFFICER_NAV.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={isCollapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#207027] text-white shadow-xs"
                      : "text-emerald-50/85 hover:bg-white/10 hover:text-white",
                    isCollapsed && "justify-center px-2"
                  )}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {visibleAdminNav.length > 0 && (
        <div>
          {!isCollapsed && (
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-emerald-200/75">
              Administration
            </p>
          )}
          <ul className="space-y-1">
            {visibleAdminNav.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={isCollapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#207027] text-white shadow-xs"
                        : "text-emerald-50/85 hover:bg-white/10 hover:text-white",
                      isCollapsed && "justify-center px-2"
                    )}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#F7F9F7] text-[#10241A]">
      {/* Skip Navigation Link for WCAG 2.2 AA Keyboard Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-[#207027] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 bg-[#123B27] text-white transition-[width] duration-200 border-r border-[#0D2C1D]",
          collapsed ? "w-[76px]" : "w-[264px]"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-3">
            <NisEmblem variant="onDark" className="h-9 w-9 shrink-0" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-white">NIS-IAMS</p>
                <p className="truncate text-[11px] text-emerald-200/80">Nigeria Immigration Service</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-lg p-1.5 text-emerald-100/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderSidebarLinks(collapsed)}

        <div className="border-t border-white/10 p-3">
          {!collapsed && (
            <div className="mb-2 rounded-lg bg-white/5 px-3 py-2">
              <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
              <p className="truncate font-mono text-[11px] text-emerald-200">{user.service_number}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-emerald-100 hover:bg-red-900/50 hover:text-white cursor-pointer",
              collapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#0D2C1D]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[280px] max-w-[85vw] flex-col bg-[#123B27] text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-3">
                <NisEmblem variant="onDark" className="h-9 w-9" />
                <div>
                  <p className="text-sm font-bold text-white">NIS-IAMS</p>
                  <p className="text-[11px] text-emerald-200/80">Nigeria Immigration Service</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-emerald-100 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderSidebarLinks(false)}

            <div className="border-t border-white/10 p-3">
              <div className="mb-2 rounded-lg bg-white/5 px-3 py-2">
                <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
                <p className="truncate font-mono text-[11px] text-emerald-200">{user.service_number}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-emerald-100 hover:bg-red-900/50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#DCE4DD] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCE4DD] text-[#123B27] hover:bg-[#EFF4F0] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleGlobalSearch} className="relative hidden sm:block sm:w-64 md:w-80">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A70]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search authorised applications..."
                aria-label="Global application search"
                className="h-10 w-full rounded-lg border border-[#DCE4DD] bg-[#F7F9F7] pl-9 pr-3 text-sm text-[#10241A] placeholder:text-[#687A70] focus:border-[#207027] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#207027]/20"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button variant="ghost" size="icon" asChild>
              <Link href="/notifications" aria-label="Notifications">
                <Bell className="h-5 w-5 text-[#123B27]" />
              </Link>
            </Button>

            <Button variant="ghost" size="icon" asChild>
              <Link href="/profile" aria-label="Profile and Settings">
                <Settings className="h-5 w-5 text-[#123B27]" />
              </Link>
            </Button>

            <Link
              href="/profile"
              className="hidden items-center gap-2.5 rounded-lg border border-[#DCE4DD] bg-[#F7F9F7] px-3 py-1.5 hover:bg-[#EFF4F0] md:flex"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#207027] text-xs font-bold text-white">
                {user.first_name[0]}
                {user.last_name[0]}
              </div>
              <div className="max-w-[170px] text-left">
                <p className="truncate text-xs font-semibold text-[#10241A]">{user.full_name}</p>
                <p className="truncate font-mono text-[11px] text-[#4A5D52]">{user.service_number}</p>
              </div>
            </Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-[#123B27]">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-[#4A5D52]">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>

          {children}
        </main>

        <footer className="border-t border-[#DCE4DD] bg-white px-4 py-4 text-xs text-[#53665A] sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 sm:flex-row">
            <p>
              &copy; {new Date().getFullYear()} Nigeria Immigration Service — Integrated Administrative Management
              System (NIS-IAMS). Authorised Personnel Only.
            </p>
            <p className="tabular-nums">ICT &amp; Cybersecurity Directorate &bull; Service Headquarters, Abuja</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
