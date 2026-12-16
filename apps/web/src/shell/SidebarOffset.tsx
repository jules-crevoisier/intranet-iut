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
        "min-h-dvh transition-[padding] duration-150 lg:py-2 lg:pr-2",
        collapsed ? "lg:pl-[var(--sidebar-width-collapsed)]" : "lg:pl-[var(--sidebar-width)]",
      )}
    >
      {/* Panneau de contenu posé sur le fond : la navigation reste sur le fond, le travail dans le panneau. */}
      <div className="flex min-h-dvh flex-col bg-bg lg:min-h-[calc(100dvh-1rem)] lg:rounded-[var(--radius-xl)] lg:border lg:border-border lg:shadow-raise">
        {children}
      </div>
    </div>
  );
}
