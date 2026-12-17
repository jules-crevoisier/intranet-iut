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
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className={cn("nx-sectionnav overflow-x-auto rounded-lg border border-border bg-surface p-1.5", className)}>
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
                  "flex min-h-11 items-center gap-2 rounded-[10px] px-4 text-[0.875rem] font-medium whitespace-nowrap no-underline! transition-colors md:min-h-10",
                  item.current
                    ? "bg-tab-dark text-white!"
                    : "text-fg data-[hovered]:bg-surface-hover data-[pressed]:bg-chip",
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
