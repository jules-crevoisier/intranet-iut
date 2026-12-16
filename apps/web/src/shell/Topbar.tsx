"use client";

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { setSidebarState, useSidebarState } from "@/lib/session";
import { Suspense, useCallback, useState } from "react";
import { Button } from "react-aria-components";
import { IconButton } from "@/ui/IconButton";
import { CommandPalette, useCommandPaletteShortcut } from "./CommandPalette";
import { MobileMenu } from "./MobileMenu";
import { Notifications } from "./Notifications";
import { ProfileMenu } from "./ProfileMenu";
import { RoleSwitcher } from "./RoleSwitcher";
import { BandBrand } from "./BandBrand";

export function Topbar() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggle = useCallback(() => setPaletteOpen((o) => !o), []);
  useCommandPaletteShortcut(toggle);
  const collapsed = useSidebarState() === "collapsed";

  return (
    <header className="on-band fixed inset-x-0 top-0 z-40 flex h-[var(--topbar-height)] items-center gap-2 px-3 md:gap-4 md:px-5">
      {/* usePathname : sous Suspense pour les routes dynamiques (Cache Components). */}
      <Suspense fallback={<span aria-hidden className="size-11 shrink-0 lg:hidden" />}>
        <MobileMenu />
      </Suspense>
      <span className="hidden lg:block">
        <IconButton
          label={collapsed ? "Déplier le menu" : "Replier le menu"}
          icon={collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          onPress={() => setSidebarState(collapsed ? "open" : "collapsed")}
        />
      </span>
      <div className="min-w-0 lg:w-[calc(var(--sidebar-width)-4rem)] lg:shrink-0">
        <BandBrand />
      </div>
      <Button
        onPress={() => setPaletteOpen(true)}
        aria-keyshortcuts="Control+K"
        className="ml-auto flex min-h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-[0.9375rem] text-fg-subtle data-[hovered]:bg-surface-muted md:ml-0 md:w-full md:max-w-md lg:max-w-xl max-md:hidden"
      >
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="flex-1 text-left">Rechercher une page ou une action</span>
        <kbd className="rounded-md border border-border px-1.5 text-sm font-sans text-fg-subtle">Ctrl K</kbd>
      </Button>
      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <span className="md:hidden">
          <IconButton label="Recherche globale" icon={<Search aria-hidden />} onPress={() => setPaletteOpen(true)} hideTooltip />
        </span>
        <span className="hidden md:block">
          <RoleSwitcher />
        </span>
        <Notifications />
        <ProfileMenu />
      </div>
      <CommandPalette isOpen={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
