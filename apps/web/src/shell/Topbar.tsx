"use client";

import { Search } from "lucide-react";
import { Suspense, useCallback, useState } from "react";
import { Button } from "react-aria-components";
import { IconButton } from "@/ui/IconButton";
import { Link } from "@/ui/Link";
import { BrandMark } from "./Brand";
import { CommandPalette, useCommandPaletteShortcut } from "./CommandPalette";
import { MobileMenu } from "./MobileMenu";
import { Notifications } from "./Notifications";
import { ProfileMenu } from "./ProfileMenu";
import { RoleSwitcher } from "./RoleSwitcher";
import { TopNav } from "./TopNav";

export function Topbar() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggle = useCallback(() => setPaletteOpen((o) => !o), []);
  useCommandPaletteShortcut(toggle);

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--topbar-height)] items-center gap-2 border-b border-border bg-surface px-3 md:gap-3 md:px-5">
      {/* usePathname : sous Suspense pour les routes dynamiques (Cache Components). */}
      <Suspense fallback={<span aria-hidden className="size-11 shrink-0 xl:hidden" />}>
        <MobileMenu />
      </Suspense>
      <Link href="/" variant="quiet" aria-label="Ma journée, accueil de l’intranet" className="flex min-h-11 shrink-0 items-center rounded-md pr-2">
        <BrandMark />
      </Link>
      <TopNav />
      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <Button
          onPress={() => setPaletteOpen(true)}
          aria-keyshortcuts="Control+K"
          className="hidden min-h-9 items-center gap-2 rounded-md border border-border px-3 text-[0.9375rem] text-fg-subtle data-[hovered]:bg-surface-hover md:flex"
        >
          <Search aria-hidden className="size-4 shrink-0" />
          <span>Rechercher</span>
          <kbd className="rounded border border-border px-1 text-xs font-sans text-fg-subtle">Ctrl K</kbd>
        </Button>
        <span className="md:hidden">
          <IconButton label="Recherche globale" icon={<Search aria-hidden />} onPress={() => setPaletteOpen(true)} hideTooltip />
        </span>
        <span className="hidden lg:block">
          <RoleSwitcher />
        </span>
        <Notifications />
        <ProfileMenu />
      </div>
      <CommandPalette isOpen={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
