"use client";

import { ChevronsUpDown } from "lucide-react";
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { setRole, useRole } from "@/lib/session";
import { roleLabels, roles, type Role } from "@/modules/registry";
import { cn } from "@/ui/cn";

/** Sélecteur du rôle de démonstration : change navigation et tableau de bord. */
export function RoleSwitcher() {
  const role = useRole();
  return (
    <MenuTrigger>
      <Button className="flex min-h-9 items-center gap-2 rounded-md border border-border-input bg-surface px-3 text-[0.9375rem] data-[hovered]:bg-surface-muted">
        <span className="text-fg-subtle">Rôle de démonstration</span>
        <span className="font-medium">{roleLabels[role]}</span>
        <ChevronsUpDown aria-hidden className="size-3.5 text-fg-subtle" />
      </Button>
      <Popover
        placement="bottom end"
        offset={6}
        className="z-50 min-w-64 rounded-lg border border-border bg-surface p-1 shadow-pop data-[entering]:animate-[ui-pop-in_120ms_ease-out]"
      >
        <Menu
          aria-label="Rôle de démonstration"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[role]}
          onSelectionChange={(k) => {
            const v = k === "all" ? undefined : [...k][0]?.toString();
            if (v) setRole(v as Role);
          }}
          className="outline-none"
        >
          {roles.map((r) => (
            <MenuItem
              key={r}
              id={r}
              textValue={roleLabels[r]}
              className={({ isFocused }) => cn("flex min-h-9 cursor-default items-center justify-between gap-3 rounded-md px-2.5 text-base outline-none", isFocused && "bg-surface-hover")}
            >
              {({ isSelected }) => (
                <>
                  <span>{roleLabels[r]}</span>
                  {isSelected ? <span className="text-sm font-medium text-accent">Actif</span> : null}
                </>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
