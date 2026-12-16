"use client";

import { CalendarDays, CircleHelp, Search } from "lucide-react";
import { Suspense, useCallback, useState } from "react";
import { IconButton } from "@/ui/IconButton";
import { Link } from "@/ui/Link";
import { BrandMark } from "./Brand";
import { CommandPalette, useCommandPaletteShortcut } from "./CommandPalette";
import { MobileMenu } from "./MobileMenu";
import { Notifications } from "./Notifications";
import { ProfileMenu } from "./ProfileMenu";
import { TopNav } from "./TopNav";

const iconLink =
  "grid size-10 place-items-center rounded-md text-fg no-underline! data-[hovered]:bg-surface-hover [&_svg]:size-5";

/** Barre du haut posée sur le fond : marque, navigation, puis les icônes d'outils. Le rôle de démonstration est dans le menu du profil. */
export function Topbar() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const toggle = useCallback(() => setPaletteOpen((o) => !o), []);
  useCommandPaletteShortcut(toggle);

  return (
    <header className="nx-topbar relative z-40 flex h-[var(--topbar-height)] items-center gap-2 border-b border-border bg-surface px-4 md:gap-5 md:px-6">
      {/* usePathname : sous Suspense pour les routes dynamiques (Cache Components). */}
      <Suspense fallback={<span aria-hidden className="size-11 shrink-0 xl:hidden" />}>
        <MobileMenu />
      </Suspense>
      <Link
        href="/"
        variant="quiet"
        aria-label="Ma journée, accueil de l’intranet"
        className="grid h-10 shrink-0 place-items-center rounded-md px-1.5 data-[hovered]:bg-surface-hover"
      >
        <BrandMark className="size-7" />
      </Link>
      <TopNav />
      <div className="ml-auto flex items-center gap-1 md:gap-2">
        <IconButton label="Rechercher (Ctrl K)" icon={<Search aria-hidden />} onPress={() => setPaletteOpen(true)} className="text-fg! md:size-10! [&_svg]:size-5!" />
        <Link href="/agenda" variant="quiet" aria-label="Agenda" className={`${iconLink} max-sm:hidden`}>
          <CalendarDays aria-hidden />
        </Link>
        <Notifications />
        <Link href="/design" variant="quiet" aria-label="Aide et design system" className={`${iconLink} max-sm:hidden`}>
          <CircleHelp aria-hidden />
        </Link>
        <ProfileMenu />
      </div>
      <CommandPalette isOpen={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
