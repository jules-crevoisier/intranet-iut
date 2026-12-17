import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

/** Pastille colorée portant une icône (décorative). */
export function IconChip({ icon: Icon, solid, size = "md", className }: { icon: LucideIcon; solid: string; size?: "sm" | "md"; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center text-white", size === "sm" ? "size-7 rounded-md" : "size-9 rounded-md", solid, className)}>
      <Icon className={size === "sm" ? "size-4" : "size-5"} strokeWidth={2} />
    </span>
  );
}
