import type { LucideIcon } from "lucide-react";
import { Link } from "./Link";
import { cn } from "./cn";

export interface SectionNavItem {
  href: string;
  label: string;
  /** Page courante : aria-current="page", graisse et soulignement épais (pas la couleur seule). */
  current?: boolean;
  icon?: LucideIcon;
}

/**
 * Navigation secondaire d'un module : une seule ligne, qui défile horizontalement
 * si elle ne tient pas. Les liens font 44 px de haut sur mobile, 36 px au-delà.
 */
export function SectionNav({ label, items, className }: { label: string; items: SectionNavItem[]; className?: string }) {
  return (
    <nav aria-label={label} className={cn("-mx-1 overflow-x-auto px-1 py-1", className)}>
      <ul className="flex w-max min-w-full flex-nowrap gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                variant="quiet"
                aria-current={item.current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-md border-b-2 px-3 text-[0.9375rem] whitespace-nowrap transition-colors md:min-h-9",
                  item.current
                    ? "border-accent bg-accent-soft font-semibold text-accent-soft-fg"
                    : "border-transparent font-medium text-fg-muted data-[hovered]:bg-surface-hover data-[hovered]:text-fg data-[hovered]:no-underline",
                )}
              >
                {Icon ? <Icon aria-hidden className="size-4 shrink-0" /> : null}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
