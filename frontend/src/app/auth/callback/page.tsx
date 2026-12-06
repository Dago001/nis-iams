"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { AuthHeroPanel } from "@/components/auth/AuthHeroPanel";
import { NisEmblem } from "@/components/brand/NisEmblem";
import { useAuth } from "@/components/providers/AppProviders";
import { Button, Card } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import type { OfficerUser, SessionInfo } from "@/types/nis";

export default function OidcCallbackPage() {
  const router = useRouter();
  const { setAuthData, notify } = useAuth();
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const completeCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const returnedState = params.get("state");
      const oidcError = params.get("error");

      if (oidcError) {
        setError(`Identity provider returned error: ${oidcError}`);
        return;
      }

      const storedRaw = sessionStorage.getItem("nis_oidc_pkce");
      sessionStorage.removeItem("nis_oidc_pkce");

      if (!code || !returnedState || !storedRaw) {
        setError("Missing or expired OIDC PKCE authentication state. Please sign in again.");
        return;
      }

      try {
        const stored = JSON.parse(storedRaw) as {
          verifier: string;
          state: string;
          nonce: string;
          redirectUri: string;
        };

        if (stored.state !== returnedState) {
          setError("OIDC state mismatch detected. Authentication aborted for security.");
          return;
        }

        const res = await apiRequest<{
          data: { user: OfficerUser; session: SessionInfo };
        }>("/auth/oidc/callback", {
          method: "POST",
          body: {
            code,
            redirect_uri: stored.redirectUri,
            code_verifier: stored.verifier,
            nonce: stored.nonce,
          },
        });

        setAuthData(res.data.user, res.data.session);
        notify({
          tone: "success",
          title: "Keycloak SSO Verified",
          description: `Authenticated as ${res.data.user.service_number}`,
        });
        router.replace("/dashboard");
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to complete Keycloak SSO verification."
        );
      }
    };

    void completeCallback();
  }, [router, setAuthData, notify]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F7] lg:flex-row">
      <AuthHeroPanel
        headline="Central Identity Verification"
        description="Completing secure authentication with the Nigeria Immigration Service identity provider."
      />
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md p-8 text-center">
          <div className="mx-auto flex justify-center">
            <NisEmblem className="h-16 w-16" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#123B27]">
            {error ? "Authentication Verification Failed" : "Completing Authentication..."}
          </h2>
          {error ? (
            <>
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-left text-sm text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <Button asChild variant="primary" className="mt-5 w-full">
                <Link href="/login">Return to Sign In</Link>
              </Button>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#4A5D52]">
              Validating officer credentials, signing keys, and authorised roles...
            </p>
          )}
        </Card>
      </main>
    </div>
  );
}
