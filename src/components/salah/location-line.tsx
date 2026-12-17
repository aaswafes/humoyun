"use client";

import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { CALC_METHODS } from "@/lib/prayer";

/** Times are only as honest as the settings behind them — so show them. */
export function LocationLine({ className }: { className?: string }) {
  const profile = useStore((s) => s.profile);
  if (!profile) return null;

  const method = CALC_METHODS.find((m) => m.id === profile.calc_method)?.label ?? profile.calc_method;
  const madhab = profile.madhab === "hanafi" ? "Hanafi" : "Shafi'i";

  return (
    <div className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-3", className)}>
      <MapPin className="size-3.5 shrink-0 text-ink-3" aria-hidden />
      <span className="font-medium text-ink">{profile.city}</span>
      <span aria-hidden>·</span>
      <span>{method}</span>
      <span aria-hidden>·</span>
      <span>{madhab} asr</span>
      <Link
        href="/settings"
        className="relative ml-auto inline-flex items-center gap-0.5 rounded-sm font-medium text-ink transition-colors duration-150 hover:text-ink-2 touch-hit [--touch-hit:-14px_-10px]"
      >
        Change
        <ChevronRight aria-hidden className="size-3.5" />
      </Link>
    </div>
  );
}
