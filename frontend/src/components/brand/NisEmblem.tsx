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

export function NisEmblem({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Nigeria Immigration Service Official Emblem"
      role="img"
    >
      <circle cx="32" cy="32" r="30" fill="#123B27" stroke="#C9A227" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="24" fill="#207027" stroke="#FFFFFF" strokeWidth="1.2" strokeOpacity="0.45" />
      {/* Institutional Shield */}
      <path
        d="M32 14L46 19.5V31.5C46 40.5 39.8 47.4 32 50.5C24.2 47.4 18 40.5 18 31.5V19.5L32 14Z"
        fill="#FFFFFF"
      />
      {/* Vertical Nigerian green-white-green institutional bands inside shield */}
      <path d="M21 21.5L27 19.2V45.3C23.3 42.3 21 37.4 21 31.5V21.5Z" fill="#207027" />
      <path d="M43 21.5L37 19.2V45.3C40.7 42.3 43 37.4 43 31.5V21.5Z" fill="#207027" />
      {/* Gold crest star */}
      <path
        d="M32 23L33.9 27.6L38.9 28L35.1 31.2L36.3 36L32 33.4L27.7 36L28.9 31.2L25.1 28L30.1 27.6L32 23Z"
        fill="#C9A227"
      />
    </svg>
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
  iconName,
  className,
}: {
  acronym: string;
  iconName?: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2D6] bg-[#EFF6F0] text-[#123B27]",
        className
      )}
      aria-hidden="true"
    >
      <CategoryIcon iconName={iconName} className="h-5 w-5 text-[#207027]" />
      <span className="absolute -bottom-1.5 right-1 rounded bg-[#123B27] px-1 py-0.5 text-[9px] font-bold tracking-wider text-white">
        {acronym.slice(0, 4)}
      </span>
    </div>
  );
}
