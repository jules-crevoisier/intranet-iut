"use client";

import { usePathname } from "next/navigation";
import { Link, cn } from "@/ui";

export interface SubNavLink {
  href: string;
  label: string;
  /** Actif seulement sur ce chemin exact. */
  exact?: boolean;
}

/** Navigation interne du module : l'entrée courante porte aria-current="page". */
export function SubNav({ links }: { links: SubNavLink[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Matériel" className="-mx-1 overflow-x-auto px-1">
      <ul className="flex w-max min-w-full gap-1 border-b border-border pb-2">
        {links.map((l) => {
          const active = l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                variant="quiet"
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-md px-3 text-[0.9375rem] md:min-h-9",
                  active ? "bg-accent-soft font-semibold text-accent-soft-fg" : "text-fg-muted",
                )}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
