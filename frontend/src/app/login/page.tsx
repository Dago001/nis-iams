"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Lock } from "lucide-react";
import { AuthHeroPanel } from "@/components/auth/AuthHeroPanel";
import { NisEmblem } from "@/components/brand/NisEmblem";
import { useAuth } from "@/components/providers/AppProviders";
import { Button, Input, Label } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import {
  loginSchema,
  mfaVerifySchema,
  type LoginFormValues,
  type MfaVerifyFormValues,
} from "@/lib/schemas";
import type { OfficerUser, SessionInfo } from "@/types/nis";

interface LoginResponse {
  data: {
    mfa_required: boolean;
    challenge_token?: string;
    message?: string;
    user?: OfficerUser;
    session?: SessionInfo;
  };
}

export default function LoginPage() {
  const { user, setAuthData, notify } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [mfaChallengeToken, setMfaChallengeToken] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { service_number: "", password: "" },
  });

  const mfaForm = useForm<MfaVerifyFormValues>({
    resolver: zodResolver(mfaVerifySchema),
    defaultValues: { code: "" },
  });

  const onLoginSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    try {
      const res = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: {
          service_number: values.service_number.trim().toUpperCase(),
          password: values.password,
        },
      });

      if (res.data.mfa_required && res.data.challenge_token) {
        setMfaChallengeToken(res.data.challenge_token);
        notify({
          tone: "info",
          title: "MFA Verification Required",
          description: res.data.message || "Enter your 6-digit authenticator code.",
        });
        return;
      }

      if (res.data.user && res.data.session) {
        setAuthData(res.data.user, res.data.session);
        notify({
          tone: "success",
          title: `Welcome, ${res.data.user.full_name}`,
          description: `Signed in as ${res.data.user.service_number}`,
        });
        router.replace("/dashboard");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setAuthError(err.message);
      } else {
        setAuthError("Unable to contact NIS-IAMS authentication service. Please try again.");
      }
    }
  };

  const onMfaSubmit = async (values: MfaVerifyFormValues) => {
    if (!mfaChallengeToken) return;
    setAuthError(null);
    try {
      const res = await apiRequest<LoginResponse>("/auth/mfa/verify", {
        method: "POST",
        body: {
          challenge_token: mfaChallengeToken,
          code: values.code.trim(),
        },
      });

      if (res.data.user && res.data.session) {
        setAuthData(res.data.user, res.data.session);
        notify({
          tone: "success",
          title: "MFA Verified",
          description: `Welcome back, ${res.data.user.full_name}`,
        });
        router.replace("/dashboard");
      }
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "MFA verification failed.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F7] lg:flex-row">
      <AuthHeroPanel />

      {/* Right Authentication Form Panel */}
      <main className="flex flex-1 flex-col justify-between px-5 py-8 sm:px-10 lg:px-14">
        {/* Mobile/Tablet Institutional Header */}
        <div className="flex items-center gap-3 lg:hidden">
          <NisEmblem className="h-12 w-12" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#207027]">
              Nigeria Immigration Service
            </p>
            <p className="text-sm font-bold text-[#123B27]">NIS-IAMS Central Access Portal</p>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">
          <div className="rounded-2xl border border-[#DCE4DD] bg-white p-6 shadow-[0_6px_24px_rgba(18,59,39,0.06)] sm:p-8">
            <div className="mb-6">
              <div className="mb-4 flex items-center gap-3">
                <NisEmblem className="h-11 w-11" />
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#207027]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Authorised Officer Sign-In</span>
                  </div>
                  <p className="text-xs text-[#53665A]">Nigeria Immigration Service</p>
                </div>
              </div>

              <h2 className="text-2xl font-bold tracking-tight text-[#123B27]">
                {mfaChallengeToken ? "Multi-Factor Verification" : "Sign in to NIS-IAMS"}
              </h2>
              <p className="mt-1.5 text-sm text-[#4A5D52]">
                {mfaChallengeToken
                  ? "Enter the 6-digit verification code generated by your authenticator application."
                  : "Authenticate using your 5-digit Service No and institutional credentials."}
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            {!mfaChallengeToken ? (
              <form
                onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                className="space-y-4"
                noValidate
              >
                <div>
                  <Label htmlFor="service_number">Service No</Label>
                  <Input
                    id="service_number"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{5}"
                    maxLength={5}
                    autoComplete="off"
                    placeholder="e.g. 00412"
                    aria-invalid={Boolean(loginForm.formState.errors.service_number)}
                    className="mt-1.5 font-mono tracking-widest"
                    {...loginForm.register("service_number", {
                      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 5);
                        e.target.value = digitsOnly;
                        loginForm.setValue("service_number", digitsOnly, { shouldValidate: false });
                      },
                    })}
                  />
                  {loginForm.formState.errors.service_number && (
                    <p className="mt-1 text-xs text-red-700">
                      {loginForm.formState.errors.service_number.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="password">Password</Label>
                  <div className="relative mt-1.5">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      aria-invalid={Boolean(loginForm.formState.errors.password)}
                      className="pr-11"
                      {...loginForm.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#53665A] hover:bg-[#EFF4F0] hover:text-[#123B27] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="mt-1 text-xs text-red-700">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={loginForm.formState.isSubmitting}
                >
                  {loginForm.formState.isSubmitting ? "Signing In..." : "Sign In"}
                </Button>
              </form>
            ) : (
              <form onSubmit={mfaForm.handleSubmit(onMfaSubmit)} className="space-y-4" noValidate>
                <div>
                  <Label htmlFor="mfa_code">6-Digit Authenticator Code</Label>
                  <Input
                    id="mfa_code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    className="mt-1.5 text-center font-mono text-lg tracking-[0.35em]"
                    {...mfaForm.register("code")}
                  />
                  {mfaForm.formState.errors.code && (
                    <p className="mt-1 text-xs text-red-700">
                      {mfaForm.formState.errors.code.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={mfaForm.formState.isSubmitting}
                >
                  {mfaForm.formState.isSubmitting ? "Verifying Code..." : "Verify & Continue"}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setMfaChallengeToken(null);
                    setAuthError(null);
                  }}
                >
                  Return to Service No Login
                </Button>
              </form>
            )}
          </div>
        </div>

        <footer className="border-t border-[#E2EAE3] pt-4 text-center text-xs text-[#53665A]">
          Official System of the Nigeria Immigration Service &bull; Unauthorised access is strictly
          prohibited and monitored under Nigerian law.
        </footer>
      </main>
    </div>
  );
}
