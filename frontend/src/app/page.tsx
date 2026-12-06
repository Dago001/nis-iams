"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { NisEmblem } from "@/components/brand/NisEmblem";
import { useAuth } from "@/components/providers/AppProviders";

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (!isLoading) {
      router.replace(user ? "/dashboard" : "/login");
    }
  }, [user, isLoading, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F9F7]">
      <div className="flex flex-col items-center gap-3 text-center">
        <NisEmblem className="h-14 w-14" />
        <h1 className="text-base font-semibold text-[#123B27]">
          Nigeria Immigration Service — NIS-IAMS
        </h1>
        <p className="text-sm text-[#4A5D52]">Redirecting to central access portal...</p>
      </div>
    </main>
  );
}
