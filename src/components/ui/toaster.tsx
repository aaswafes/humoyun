"use client";

import { createPortal } from "react-dom";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { useMounted } from "./overlays";

const ICONS = {
  default: Info,
  success: CheckCircle2,
  danger: AlertCircle,
};

export function Toaster() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  const mounted = useMounted();
  if (!mounted) return null;

  return createPortal(
    <div
      aria-live="polite"
      // Above the tab bar and the home indicator on a phone (--bottom-inset);
      // 16px off the edge on a desktop, as before.
      className="pointer-events-none fixed bottom-[calc(var(--bottom-inset)+16px)] left-1/2 z-[200] flex w-[min(92vw,380px)] -translate-x-1/2 flex-col gap-2"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.tone ?? "default"];
        return (
          // Inverse: an ink slab on the light page, a pale one on the dark.
          // The tone is carried by the icon's shape, not its colour: success
          // green and danger red both fall under 3:1 on the pale dark-theme
          // slab, and the accent is no better on ink.
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto flex items-start gap-2.5 rounded-lg bg-ink px-3.5 py-3 text-canvas",
              "shadow-lg anim-slide",
            )}
          >
            <Icon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                t.tone === "danger" ? "text-canvas" : "text-canvas/70",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium leading-snug">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[13px] leading-snug text-canvas/70">{t.description}</p>
              )}
            </div>
            {t.action && (
              <button
                onClick={() => { t.action!.run(); dismiss(t.id); }}
                className={cn(
                  "relative -my-1 shrink-0 rounded-md px-2 py-1 text-[13px] font-semibold text-canvas",
                  "underline decoration-canvas/40 underline-offset-2 hover:bg-canvas/15 cursor-pointer transition-colors",
                  "touch-hit",
                )}
              >
                {t.action.label}
              </button>
            )}
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
