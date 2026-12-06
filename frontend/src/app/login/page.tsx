"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  Mail,
} from "lucide-react";
import { NisEmblem } from "@/components/brand/NisEmblem";
import { useAuth } from "@/components/providers/AppProviders";
import { Button, Input, Label } from "@/components/ui/primitives";
import { ApiError, apiRequest } from "@/lib/api";
import { generatePkcePair, generateRandomToken } from "@/lib/pkce";
import {
  loginSchema,
  mfaVerifySchema,
  type LoginFormValues,
  type MfaVerifyFormValues,
} from "@/lib/schemas";
import type { OfficerUser, SessionInfo } from "@/types/nis";

const HERO_BACKGROUNDS = [
  {
    src: "/images/nis-hq-atrium.jpg",
    alt: "Nigeria Immigration Service institutional headquarters atrium at twilight",
    caption: "Service Headquarters, Sauka — Abuja",
  },
  {
    src: "/images/nis-border-gateway.jpg",
    alt: "Modern Nigerian international border control gateway concourse",
    caption: "National Border Management & Identity Infrastructure",
  },
];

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
  const [bgIndex, setBgIndex] = React.useState(0);
  const [showPassword, setShowPassword] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [mfaChallengeToken, setMfaChallengeToken] = React.useState<string | null>(null);
  const [isOidcRedirecting, setIsOidcRedirecting] = React.useState(false);

  React.useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setBgIndex((prev) => (prev + 1) % HERO_BACKGROUNDS.length);
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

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

  const startKeycloakOidcPkce = async () => {
    setAuthError(null);
    setIsOidcRedirecting(true);
    try {
      const cfgRes = await apiRequest<{
        data: {
          authorization_endpoint: string;
          client_id: string;
        };
      }>("/auth/oidc/config");

      const { verifier, challenge } = await generatePkcePair();
      const state = generateRandomToken(24);
      const nonce = generateRandomToken(24);
      const redirectUri = `${window.location.origin}/auth/callback`;

      sessionStorage.setItem(
        "nis_oidc_pkce",
        JSON.stringify({ verifier, state, nonce, redirectUri })
      );

      const url = new URL(cfgRes.data.authorization_endpoint);
      url.searchParams.set("client_id", cfgRes.data.client_id);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid profile email");
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("state", state);
      url.searchParams.set("nonce", nonce);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "S256");

      window.location.assign(url.toString());
    } catch {
      setIsOidcRedirecting(false);
      setAuthError("Unable to initiate Keycloak OIDC Single Sign-On redirect.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F7] lg:flex-row">
      {/* Left Institutional Visual Panel */}
      <section className="relative hidden overflow-hidden bg-[#123B27] lg:flex lg:w-[54%] lg:flex-col lg:justify-between lg:p-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={HERO_BACKGROUNDS[bgIndex].src}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
            className="absolute inset-0"
          >
            <Image
              src={HERO_BACKGROUNDS[bgIndex].src}
              alt={HERO_BACKGROUNDS[bgIndex].alt}
              fill
              priority
              sizes="54vw"
              className="object-cover"
            />
          </motion.div>
        </AnimatePresence>

        {/* Dignified Deep Forest Green Overlay for High Text Contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0D2C1D]/95 via-[#123B27]/80 to-[#123B27]/70"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-4">
          <NisEmblem className="h-14 w-14 shrink-0" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
              Federal Republic of Nigeria
            </p>
            <p className="text-lg font-bold tracking-tight text-white">
              Nigeria Immigration Service
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-white/10 px-3.5 py-1 text-xs font-medium text-emerald-100">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Central Identity &amp; Enterprise Access Platform
          </p>
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-white">
            Integrated Administrative Management System
          </h1>
          <p className="mt-4 text-base leading-relaxed text-emerald-50/90">
            Unified, role-governed access to authorised Nigeria Immigration Service operational,
            administrative and intelligence applications — secured by Keycloak Single Sign-On,
            Multi-Factor Authentication and continuous audit governance.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-200/80">
                Identity Standard
              </p>
              <p className="mt-1 text-sm font-semibold text-white">OIDC + PKCE / MFA</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-200/80">
                Access Control
              </p>
              <p className="mt-1 text-sm font-semibold text-white">RBAC &amp; ABAC</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-200/80">
                Compliance
              </p>
              <p className="mt-1 text-sm font-semibold text-white">OWASP ASVS L2 / NDPA</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-100/75">
          <span>{HERO_BACKGROUNDS[bgIndex].caption}</span>
          <div className="flex items-center gap-2" aria-hidden="true">
            {HERO_BACKGROUNDS.map((bg, idx) => (
              <span
                key={bg.src}
                className={`h-1.5 rounded-full transition-all ${
                  idx === bgIndex ? "w-6 bg-white" : "w-1.5 bg-white/40"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Right Authentication Form Panel */}
      <main className="flex flex-1 flex-col justify-between px-5 py-8 sm:px-10 lg:px-14">
        {/* Mobile/Tablet Institutional Header */}
        <div className="flex items-center gap-3 lg:hidden">
          <NisEmblem className="h-11 w-11 shrink-0" />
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
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#207027]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Authorised Officer Sign-In</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#123B27]">
                {mfaChallengeToken ? "Multi-Factor Verification" : "Sign in to NIS-IAMS"}
              </h2>
              <p className="mt-1.5 text-sm text-[#4A5D52]">
                {mfaChallengeToken
                  ? "Enter the 6-digit verification code generated by your authenticator application."
                  : "Authenticate using your official NIS Service Number and institutional credentials."}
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
              <>
                <form
                  onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <Label htmlFor="service_number">NIS Service Number</Label>
                    <Input
                      id="service_number"
                      type="text"
                      autoComplete="username"
                      placeholder="e.g. NIS/2020/00412"
                      aria-invalid={Boolean(loginForm.formState.errors.service_number)}
                      className="mt-1.5 font-mono uppercase"
                      {...loginForm.register("service_number")}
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
                    {loginForm.formState.isSubmitting ? "Authenticating via Keycloak..." : "Sign In"}
                  </Button>
                </form>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#E5ECE6]" />
                  <span className="text-xs font-medium uppercase tracking-wider text-[#687A70]">
                    Or Central Identity Redirect
                  </span>
                  <div className="h-px flex-1 bg-[#E5ECE6]" />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full border-[#B9CCBC] text-[#123B27]"
                  onClick={startKeycloakOidcPkce}
                  disabled={isOidcRedirecting}
                >
                  <KeyRound className="h-4 w-4 text-[#207027]" aria-hidden="true" />
                  <span>
                    {isOidcRedirecting
                      ? "Redirecting to Keycloak..."
                      : "Sign in with Keycloak SSO (OIDC PKCE)"}
                  </span>
                </Button>
              </>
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
                  Return to Service Number Login
                </Button>
              </form>
            )}

            {/* Support Information Block */}
            <div className="mt-6 rounded-xl border border-[#E6EEE8] bg-[#F7F9F7] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#123B27]">
                <HelpCircle className="h-4 w-4 text-[#207027]" aria-hidden="true" />
                <span>ICT Service Desk &amp; Account Assistance</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#4A5D52]">
                Service Numbers are issued by Personnel Administration. Telephone numbers cannot be
                used to sign in.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#123B27]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#207027]" aria-hidden="true" />
                  ict-servicedesk@immigration.gov.ng
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#207027]" aria-hidden="true" />
                  +234 (0) 9 870 0100
                </span>
              </div>
            </div>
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
