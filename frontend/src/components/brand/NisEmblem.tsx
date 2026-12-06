import * as React from "react";
import {
  Briefcase,
  FileText,
  Fingerprint,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Package,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function NisEmblem({
  className = "h-10 w-10",
  variant = "default",
}: {
  className?: string;
  variant?: "default" | "onDark";
}) {
  const src = variant === "onDark" ? "/images/nis-logo-white.png" : "/images/nis-logo.png";

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl",
        variant === "onDark" && "bg-white p-1 shadow-xs ring-1 ring-white/30",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Nigeria Immigration Service Official Logo"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Fingerprint,
  Users,
  Landmark,
  Package,
  Shield,
  Search,
  GraduationCap,
  HeartPulse,
  Globe,
  FileText,
  Briefcase,
  Layers,
};

export function CategoryIcon({
  iconName,
  className = "h-5 w-5",
}: {
  iconName?: string | null;
  className?: string;
}) {
  const Icon = (iconName && ICON_MAP[iconName]) || Layers;
  return <Icon className={className} aria-hidden="true" />;
}

export function AppLogoBadge({
  acronym,
  logoUrl,
  className,
}: {
  acronym: string;
  iconName?: string | null;
  logoUrl?: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2D6] bg-white p-1.5 shadow-[0_1px_2px_rgba(18,59,39,0.06)]",
        className
      )}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoUrl || "/images/nis-logo.png"}
        alt=""
        className="h-full w-full object-contain"
      />
      <span className="absolute -bottom-1.5 right-0.5 rounded bg-[#123B27] px-1 py-0.5 text-[9px] font-bold tracking-wider text-white">
        {acronym.slice(0, 4)}
      </span>
    </div>
  );
}
