"use client";

import type { ReactNode } from "react";
import { useSidebarState } from "@/lib/session";
import { cn } from "@/ui/cn";

/** Décale le contenu selon la largeur de la barre latérale (desktop). */
export function SidebarOffset({ children }: { children: ReactNode }) {
  const collapsed = useSidebarState() === "collapsed";
  return (
    <div
      className={cn(
        "min-h-dvh pt-[var(--topbar-height)] transition-[padding] duration-150",
        collapsed ? "lg:pl-[var(--sidebar-width-collapsed)]" : "lg:pl-[var(--sidebar-width)]",
      )}
    >
      {children}
    </div>
  );
}
