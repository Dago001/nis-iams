"use client";

import * as React from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { NisEmblem } from "@/components/brand/NisEmblem";

export const NIS_AUTH_BACKGROUNDS = [
  {
    src: "/images/nis-tech-building.jpg",
    alt: "Nigeria Immigration Service Technology Building exterior in Abuja",
    caption: "NIS Technology Building — Service Headquarters, Abuja",
  },
  {
    src: "/images/nis-1.jpeg",
    alt: "Nigeria Immigration Service Technology Building illuminated facade at twilight",
    caption: "Service Headquarters, Sauka — Abuja",
  },
  {
    src: "/images/nis-2.jpeg",
    alt: "Nigeria Immigration Service Technology Building curved wing at dusk",
    caption: "NIS Enterprise Technology Wing — Abuja",
  },
  {
    src: "/images/nis-6.jpeg",
    alt: "Nigeria Immigration Service reception lobby with officers and official crest",
    caption: "NIS Headquarters Reception & Officer Desk",
  },
  {
    src: "/images/nis-3.jpeg",
    alt: "Nigeria Immigration Service Technology Building glass atrium staircase",
    caption: "NIS Technology Building Atrium",
  },
  {
    src: "/images/nis-4.jpeg",
    alt: "Nigeria Immigration Service executive concourse and elevator hall",
    caption: "NIS Headquarters Executive Concourse",
  },
  {
    src: "/images/nis-5.jpeg",
    alt: "Nigeria Immigration Service command and operations briefing auditorium",
    caption: "NIS Command Briefing & Operations Auditorium",
  },
] as const;

export function AuthHeroPanel({
  headline = "Integrated Administrative Management System",
  description = "Unified, role-governed access to authorised Nigeria Immigration Service operational, administrative and intelligence applications.",
}: {
  headline?: string;
  description?: string;
}) {
  const [bgIndex, setBgIndex] = React.useState(0);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setBgIndex((prev) => (prev + 1) % NIS_AUTH_BACKGROUNDS.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, []);

  const current = NIS_AUTH_BACKGROUNDS[bgIndex];

  return (
    <section className="relative hidden overflow-hidden bg-[#123B27] lg:flex lg:w-[54%] lg:flex-col lg:justify-between lg:p-12">
      <AnimatePresence mode="wait">
        <motion.div
          key={current.src}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.0, ease: "easeInOut" }}
          className="absolute inset-0"
        >
          <Image
            src={current.src}
            alt={current.alt}
            fill
            priority={bgIndex === 0}
            sizes="54vw"
            className="object-cover"
          />
        </motion.div>
      </AnimatePresence>

      {/* Balanced Deep Forest Green Gradient Overlay preserving photo clarity and WCAG AA text contrast */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#0D2C1D]/92 via-[#123B27]/58 to-[#0D2C1D]/72"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center gap-4">
        <NisEmblem variant="onDark" className="h-14 w-14" />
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
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-white drop-shadow-xs">
          {headline}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-emerald-50/95">
          {description}
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-between text-xs text-emerald-100/85">
        <span>{current.caption}</span>
        <div className="flex items-center gap-1.5" role="group" aria-label="Background slide selector">
          {NIS_AUTH_BACKGROUNDS.map((bg, idx) => (
            <button
              key={bg.src}
              type="button"
              onClick={() => setBgIndex(idx)}
              aria-label={`View slide ${idx + 1}: ${bg.caption}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === bgIndex ? "w-6 bg-white" : "w-1.5 bg-white/45 hover:bg-white/75"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
