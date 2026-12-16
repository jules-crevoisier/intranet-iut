"use client";

import { LogOut } from "lucide-react";
import { Suspense } from "react";
import {
  Button,
  Header,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
  type Selection,
} from "react-aria-components";
import { setRole, useRole } from "@/lib/session";
import { setThemePreference, themeLabels, useThemePreference, type ThemePreference } from "@/lib/theme";
import { roleLabels, roles, type Role } from "@/modules/registry";
import { cn } from "@/ui/cn";
import { useIdentity } from "./Identity";

const itemClass = ({ isFocused }: { isFocused: boolean }) =>
  cn("flex min-h-11 cursor-default items-center justify-between gap-3 rounded-md px-2.5 text-base outline-none md:min-h-9", isFocused && "bg-surface-hover");

const sectionTitle = "px-2.5 pb-1 pt-2 text-sm font-medium text-fg-subtle";

function first(keys: Selection): string | undefined {
  return keys === "all" ? undefined : [...keys][0]?.toString();
}

const triggerClass = "flex min-h-11 items-center gap-2 rounded-md px-1.5 data-[hovered]:bg-surface-hover md:min-h-9";
const avatarClass = "grid size-8 place-items-center rounded-full bg-[#ffd2cf] text-[0.75rem] font-medium text-[#222222]";

/** Le nom vient du serveur (compte de démonstration du rôle) : attente sous Suspense. */
export function ProfileMenu() {
  return (
    <Suspense
      fallback={
        <span role="status" className={triggerClass}>
          <span aria-hidden className={avatarClass} />
          <span className="sr-only">Chargement du profil</span>
        </span>
      }
    >
      <ProfileMenuInner />
    </Suspense>
  );
}

function ProfileMenuInner() {
  const role = useRole();
  const theme = useThemePreference();
  const identity = useIdentity();
  const user = identity ?? { name: roleLabels[role], detail: "Compte de démonstration" };
  const initials = identity
    ? identity.name
        .split(" ")
        .map((p) => p[0])
        .join("")
    : roleLabels[role].slice(0, 2);

  return (
    <MenuTrigger>
      <Button className={triggerClass}>
        <span aria-hidden className={avatarClass}>
          {initials}
        </span>
        <span className="sr-only">Menu du profil, {user.name}</span>
      </Button>
      <Popover
        placement="bottom end"
        offset={8}
        className="z-50 w-[min(18rem,calc(100vw-1.5rem))] rounded-[10px] border border-border bg-surface p-1 data-[entering]:animate-[ui-pop-in_120ms_ease-out]"
      >
        <Menu aria-label="Profil et préférences" className="max-h-[75dvh] overflow-auto outline-none">
          <MenuSection>
            <Header className="flex flex-col px-2.5 py-2">
              <span className="font-semibold">{user.name}</span>
              <span className="text-sm text-fg-subtle">{user.detail}</span>
            </Header>
          </MenuSection>
          <Separator className="my-1 h-px bg-border" />
          <MenuSection selectionMode="single" selectedKeys={[role]} onSelectionChange={(k) => { const v = first(k); if (v) setRole(v as Role); }}>
            <Header className={sectionTitle}>Rôle de démonstration</Header>
            {roles.map((r) => (
              <MenuItem key={r} id={r} textValue={roleLabels[r]} className={itemClass}>
                {({ isSelected }) => (
                  <>
                    <span>{roleLabels[r]}</span>
                    {isSelected ? <span className="text-sm font-medium text-accent">Actif</span> : null}
                  </>
                )}
              </MenuItem>
            ))}
          </MenuSection>
          <Separator className="my-1 h-px bg-border" />
          <MenuSection selectionMode="single" selectedKeys={[theme]} onSelectionChange={(k) => { const v = first(k); if (v) setThemePreference(v as ThemePreference); }}>
            <Header className={sectionTitle}>Thème</Header>
            {(Object.keys(themeLabels) as ThemePreference[]).map((t) => (
              <MenuItem key={t} id={t} textValue={themeLabels[t]} className={itemClass}>
                {({ isSelected }) => (
                  <>
                    <span>{themeLabels[t]}</span>
                    {isSelected ? <span className="text-sm font-medium text-accent">Actif</span> : null}
                  </>
                )}
              </MenuItem>
            ))}
          </MenuSection>
          <Separator className="my-1 h-px bg-border" />
          <MenuItem href="/connexion" textValue="Se déconnecter" className={itemClass}>
            <span>Se déconnecter</span>
            <LogOut aria-hidden className="size-4 text-fg-subtle" />
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
