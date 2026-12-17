"use client";

import * as React from "react";
import { TRIAGE_LEGEND } from "./triage-keys";

/**
 * A key, as a soft chip. Kbd is a hint beside a control — plain text, and it
 * rightly vanishes on a touch screen; here the keys ARE the content, and the
 * legend can still open on one — an iPad with a keyboard, by its "?" key —
 * where a hidden Kbd left a column of labels with nothing to label.
 */
function KeyCap({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-hover px-1 font-sans text-[12px] font-medium leading-none text-ink-2">
      {children}
    </kbd>
  );
}

/**
 * The keyboard legend. It used to hold a permanent column of the rail; now it
 * lives behind the "?" in the header and the "?" key, which is where a
 * reference belongs — read once, then never in the way again.
 */
export function LegendList() {
  return (
    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {TRIAGE_LEGEND.map((section) => (
        <div key={section.title}>
          <p className="mb-2 text-[12px] text-ink-3">
            {section.title}
          </p>
          <ul className="flex flex-col gap-1.5">
            {section.items.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                <span className="flex w-[56px] shrink-0 items-center gap-0.5">
                  {item.keys.map((k) => (
                    <KeyCap key={k}>{k}</KeyCap>
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink-2">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
