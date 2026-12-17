import type { LucideIcon } from "lucide-react";
import { Link } from "./Link";
import { cn } from "./cn";

export interface SectionNavItem {
  href: string;
  label: string;
  /** Page courante : aria-current="page", fond clair et graisse (pas la couleur seule). */
  current?: boolean;
  icon?: LucideIcon;
}

/**
 * Navigation secondaire d'un module, même forme que les sélecteurs de l'emploi du temps :
 * une seule ligne, qui défile horizontalement si elle ne tient pas. Les liens font 44 px de haut sur mobile, 36 px au-delà.
 */
export function SectionNav({ label, items, className }: { label: string; items: SectionNavItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={label} className={cn("nx-sectionnav max-w-full self-start overflow-x-auto rounded-[12px] bg-chip p-1", className)}>
      <ul className="flex w-max flex-nowrap gap-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                variant="quiet"
                aria-current={item.current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-[8px] px-3 text-sm whitespace-nowrap no-underline! transition-colors md:min-h-9",
                  item.current
                    ? "bg-surface font-semibold text-fg!"
                    : "font-medium text-fg-muted! data-[hovered]:text-fg!",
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
