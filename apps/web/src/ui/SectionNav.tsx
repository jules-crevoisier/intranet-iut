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
    <nav aria-label={label} className={cn("nx-sectionnav overflow-x-auto rounded-md border border-border bg-surface", className)}>
      <ul className="flex w-max min-w-full flex-nowrap">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1 shrink-0 border-l border-border first:border-l-0">
              <Link
                href={item.href}
                variant="quiet"
                aria-current={item.current ? "page" : undefined}
                className={cn(
                  "m-0.5 flex min-h-10 items-center gap-2 rounded-md px-4 text-[0.875rem] font-medium whitespace-nowrap no-underline! transition-colors",
                  item.current
                    ? "bg-surface-hover text-fg"
                    : "text-fg data-[hovered]:bg-surface-hover",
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
