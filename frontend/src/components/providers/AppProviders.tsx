"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { apiRequest } from "@/lib/api";
import type { OfficerUser, SessionInfo } from "@/types/nis";

interface ToastItem {
  id: string;
  tone: "success" | "error" | "info";
  title: string;
  description?: string;
}

interface AuthContextValue {
  user: OfficerUser | null;
  session: SessionInfo | null;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
  refreshSession: () => Promise<OfficerUser | null>;
  setAuthData: (user: OfficerUser | null, session: SessionInfo | null) => void;
  logout: () => Promise<void>;
  notify: (toast: Omit<ToastItem, "id">) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [user, setUser] = React.useState<OfficerUser | null>(null);
  const [session, setSession] = React.useState<SessionInfo | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const notify = React.useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5000);
  }, []);

  const refreshSession = React.useCallback(async (): Promise<OfficerUser | null> => {
    try {
      const res = await apiRequest<{ data: { user: OfficerUser; session: SessionInfo } }>("/auth/me");
      setUser(res.data.user);
      setSession(res.data.session);
      return res.data.user;
    } catch {
      setUser(null);
      setSession(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiRequest<{ data: { user: OfficerUser; session: SessionInfo } }>("/auth/me")
      .then((res) => {
        if (!active) return;
        setUser(res.data.user);
        setSession(res.data.session);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setSession(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setAuthData = React.useCallback((nextUser: OfficerUser | null, nextSession: SessionInfo | null) => {
    setUser(nextUser);
    setSession(nextSession);
    setIsLoading(false);
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Clear local state regardless
    } finally {
      setUser(null);
      setSession(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const hasPermission = React.useCallback(
    (permission: string): boolean => {
      if (!user) return false;
      if (user.roles.some((r) => r.slug === "super_admin")) return true;
      return user.permissions.includes(permission);
    },
    [user]
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      hasPermission,
      refreshSession,
      setAuthData,
      logout,
      notify,
    }),
    [user, session, isLoading, hasPermission, refreshSession, setAuthData, logout, notify]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={value}>
        {children}
        {/* Accessible Toast Notification Region */}
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-4 shadow-lg ${
                t.tone === "error"
                  ? "border-red-200"
                  : t.tone === "success"
                    ? "border-emerald-200"
                    : "border-[#DCE4DD]"
              }`}
            >
              {t.tone === "success" && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#207027]" />}
              {t.tone === "error" && <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
              {t.tone === "info" && <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#123B27]" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#10241A]">{t.title}</p>
                {t.description && <p className="mt-0.5 text-xs text-[#4A5D52]">{t.description}</p>}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="rounded p-1 text-[#687A70] hover:bg-[#EFF4F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AppProviders");
  }
  return ctx;
}
