"use client";

import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Button, Link, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { cn } from "@/ui/cn";
import { isActiveHref, useNavItems } from "./SidebarNav";

/** Nombre d'entrées affichées directement dans la barre ; les suivantes vont dans « Plus ». */
const VISIBLE = 7;

const itemClass =
  "flex h-9 items-center gap-1.5 rounded-md px-3 text-[0.9375rem] whitespace-nowrap outline-none transition-colors";

function Items() {
  const pathname = usePathname();
  const items = useNavItems();
  const shown = items.slice(0, VISIBLE);
  const more = items.slice(VISIBLE);
  const moreActive = more.some((i) => isActiveHref(i.href, pathname));

  return (
    <ul className="flex items-center gap-0.5">
      {shown.map((item) => {
        const active = isActiveHref(item.href, pathname);
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                itemClass,
                active ? "bg-surface-hover font-semibold text-fg" : "font-medium text-fg-muted data-[hovered]:bg-surface-hover data-[hovered]:text-fg",
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
      {more.length > 0 ? (
        <li>
          <MenuTrigger>
            <Button
              className={cn(
                itemClass,
                moreActive ? "bg-surface-hover font-semibold text-fg" : "font-medium text-fg-muted data-[hovered]:bg-surface-hover data-[hovered]:text-fg",
              )}
            >
              Plus
              <ChevronDown aria-hidden className="size-4" />
            </Button>
            <Popover placement="bottom start" offset={6} className="z-50 min-w-56 rounded-lg border border-border bg-surface p-1">
              <Menu aria-label="Autres modules" className="outline-none">
                {more.map((item) => {
                  const Icon = item.icon;
                  return (
                    <MenuItem
                      key={item.id}
                      href={item.href}
                      textValue={item.label}
                      className={({ isFocused }) =>
                        cn("flex min-h-10 cursor-default items-center gap-2.5 rounded-md px-2.5 text-[0.9375rem] outline-none", isFocused && "bg-surface-hover")
                      }
                    >
                      <Icon aria-hidden className="size-4 text-fg-muted" />
                      {item.label}
                    </MenuItem>
                  );
                })}
              </Menu>
            </Popover>
          </MenuTrigger>
        </li>
      ) : null}
    </ul>
  );
}

/** Navigation principale horizontale (écrans larges). Sur écran étroit, voir MobileMenu. */
export function TopNav() {
  return (
    <nav aria-label="Navigation principale" className="hidden min-w-0 xl:block">
      <Suspense fallback={<span className="block h-9 w-[36rem]" />}>
        <Items />
      </Suspense>
    </nav>
  );
}
