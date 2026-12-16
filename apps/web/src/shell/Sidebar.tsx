"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { setSidebarState, useSidebarState } from "@/lib/session";
import { cn } from "@/ui/cn";
import { IconButton } from "@/ui/IconButton";
import { SidebarNav } from "./SidebarNav";

/** Barre latérale desktop, repliable. Sur mobile, voir MobileMenu. */
export function Sidebar() {
  const collapsed = useSidebarState() === "collapsed";
  return (
    <div
      className={cn(
        "fixed bottom-0 left-0 top-[var(--topbar-height)] z-30 hidden flex-col gap-4 border-r border-border bg-surface px-3 py-4 transition-[width] duration-150 lg:flex",
        collapsed ? "w-[var(--sidebar-width-collapsed)]" : "w-[var(--sidebar-width)]",
      )}
    >
      <div className="flex-1 overflow-y-auto">
        <SidebarNav collapsed={collapsed} />
      </div>
      <div className={cn("flex", collapsed ? "justify-center" : "justify-end")}>
        <IconButton
          label={collapsed ? "Développer la barre latérale" : "Réduire la barre latérale"}
          icon={collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          onPress={() => setSidebarState(collapsed ? "open" : "collapsed")}
        />
      </div>
    </div>
  );
}
