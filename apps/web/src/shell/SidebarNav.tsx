"use client";

import { LayoutDashboard, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Link } from "react-aria-components";
import { useRole } from "@/lib/session";
import { getNavigationModules } from "@/modules/registry";
import { cn } from "@/ui/cn";
import { Skeleton, SkeletonGroup } from "@/ui/Skeleton";
import { Tooltip } from "@/ui/Tooltip";
import { useEnabledModules } from "./EnabledModules";

interface Item {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Liste de navigation : registre des modules, filtrée par rôle et par les modules activés en base. */
export function SidebarNav({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Suspense
      fallback={
        <SkeletonGroup label="Chargement de la navigation" className="flex flex-col gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </SkeletonGroup>
      }
    >
      <NavList collapsed={collapsed} />
    </Suspense>
  );
}

function NavList({ collapsed }: { collapsed: boolean }) {
  const role = useRole();
  const pathname = usePathname();
  const enabled = useEnabledModules();
  const items: Item[] = [
    { id: "accueil", label: "Ma journée", href: "/", icon: LayoutDashboard },
    ...getNavigationModules(role, enabled).map((m) => ({ id: m.id, label: m.label, href: m.route, icon: m.icon })),
  ];

  return (
    <nav aria-label="Navigation principale">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          const link = (
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[0.9375rem] outline-none transition-colors lg:min-h-10",
                collapsed && "justify-center px-0",
                active
                  ? "bg-accent-soft font-semibold text-accent-soft-fg"
                  : "font-medium text-fg-muted data-[hovered]:bg-surface-hover data-[hovered]:text-fg",
              )}
            >
              <Icon aria-hidden className={cn("size-[1.125rem] shrink-0", active ? "text-accent-soft-fg" : "text-fg-subtle group-data-[hovered]:text-fg")} />
              <span className={collapsed ? "sr-only" : "truncate"}>{item.label}</span>
            </Link>
          );
          return (
            <li key={item.id}>
              {collapsed ? (
                <Tooltip content={item.label} placement="right" delay={300}>
                  {link}
                </Tooltip>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
