"use client";

import { ChevronRight } from "lucide-react";
import { Breadcrumb, Breadcrumbs as AriaBreadcrumbs, Link } from "react-aria-components";

export interface Crumb {
  label: string;
  href: string;
}

/** Le dernier élément est la page courante. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Fil d’Ariane">
      <AriaBreadcrumbs className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((c) => (
          <Breadcrumb key={c.href} id={c.href} className="flex items-center gap-1">
            <Link
              href={c.href}
              className="rounded-sm px-0.5 text-fg-muted underline-offset-[3px] data-[hovered]:text-fg data-[hovered]:underline data-[current]:font-medium data-[current]:text-fg data-[current]:no-underline"
            >
              {c.label}
            </Link>
            <ChevronRight aria-hidden className="size-3.5 text-fg-subtle [li:last-child_&]:hidden" />
          </Breadcrumb>
        ))}
      </AriaBreadcrumbs>
    </nav>
  );
}
