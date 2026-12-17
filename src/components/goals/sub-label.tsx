import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * The quiet heading inside a group of the goal sheet: it says its piece in
 * sentence case and gets out of the way.
 */
export function SubLabel({
  children, className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("text-[13px] font-medium text-ink-3", className)}>{children}</span>
  );
}
