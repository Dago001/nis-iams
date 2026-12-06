"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Info, ShieldCheck, Star } from "lucide-react";
import { AppLogoBadge } from "@/components/brand/NisEmblem";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { INTEGRATION_METHOD_LABELS, STATUS_META, cn } from "@/lib/utils";
import type { PortalApplication } from "@/types/nis";

interface ApplicationCardProps {
  application: PortalApplication;
  onLaunch: (app: PortalApplication) => void;
  onToggleFavourite: (app: PortalApplication) => void;
  isLaunching?: boolean;
}

export function ApplicationCard({
  application,
  onLaunch,
  onToggleFavourite,
  isLaunching = false,
}: ApplicationCardProps) {
  const status = STATUS_META[application.operational_status] ?? STATUS_META.not_monitored;

  return (
    <Card className="flex h-full min-w-0 flex-col justify-between p-5 transition-shadow hover:shadow-[0_4px_14px_rgba(18,59,39,0.08)]">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <AppLogoBadge
              acronym={application.acronym}
              iconName={application.category?.icon}
              logoUrl={application.logo_url}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#207027]">
                  {application.acronym}
                </span>
                {application.is_simulator && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900">
                    Simulator
                  </span>
                )}
              </div>
              <h3 className="truncate text-base font-semibold text-[#10241A]" title={application.name}>
                {application.name}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleFavourite(application)}
            aria-label={
              application.is_favourite
                ? `Remove ${application.name} from favourites`
                : `Add ${application.name} to favourites`
            }
            aria-pressed={Boolean(application.is_favourite)}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer",
              application.is_favourite
                ? "border-amber-300 bg-amber-50 text-amber-600"
                : "border-[#DCE4DD] bg-white text-[#687A70] hover:bg-[#F3F7F4] hover:text-[#123B27]"
            )}
          >
            <Star className={cn("h-4 w-4", application.is_favourite && "fill-amber-500")} />
          </button>
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#4A5D52]">
          {application.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge className={status.badgeClass}>
            <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} aria-hidden="true" />
            {status.label}
            {typeof application.last_response_time_ms === "number" &&
              application.operational_status === "operational" && (
                <span className="ml-0.5 tabular-nums opacity-80">
                  ({application.last_response_time_ms}ms)
                </span>
              )}
          </Badge>

          {application.category && (
            <Badge className="border-[#DCE4DD] bg-[#F7F9F7] text-[#354B3E]">
              {application.category.name}
            </Badge>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-[#EDF2EE] pt-4">
        <div className="mb-3 flex items-center justify-between text-xs text-[#53665A]">
          <span className="truncate">{INTEGRATION_METHOD_LABELS[application.integration_method]}</span>
          {application.sso_enabled ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#207027]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              SSO Ready
            </span>
          ) : (
            <span className="shrink-0 text-[#687A70]">Separate Login</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            className="flex-1"
            onClick={() => onLaunch(application)}
            disabled={isLaunching}
          >
            <span>{isLaunching ? "Opening..." : "Access Application"}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/applications/${application.id}`} aria-label={`Details for ${application.name}`}>
              <Info className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Details</span>
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}
