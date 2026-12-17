"use client";

import type { Role } from "@/modules/registry";
import { modules, roles } from "@/modules/registry";
import { createLocalStore } from "./local-store";

const store = createLocalStore<Role>(
  "iut-role",
  "enseignant",
  (v): v is Role => (roles as readonly string[]).includes(v),
);

/** Rôle de démonstration courant (simule le retour du SSO). */
export const useRole = store.useValue;

/** Change le rôle de démonstration et le recopie dans un cookie lu par le serveur (src/server/context.ts). */
export function setRole(role: Role) {
  store.set(role);
  document.cookie = `nexus-role=${role}; path=/; max-age=31536000; samesite=lax`;
  // Page d'un module fermé au nouveau profil (le gestionnaire n'a pas d'emploi du temps) : retour à « Ma journée »
  // plutôt qu'une page introuvable.
  const path = window.location.pathname;
  const courant = [...modules].filter((m) => path === m.route || path.startsWith(`${m.route}/`)).sort((a, b) => b.route.length - a.route.length)[0];
  if (courant && !courant.roles.includes(role)) {
    window.location.assign("/");
    return;
  }
  window.dispatchEvent(new Event("nexus-role-change"));
}

const sidebarStore = createLocalStore<"open" | "collapsed">(
  "iut-sidebar",
  "open",
  (v): v is "open" | "collapsed" => v === "open" || v === "collapsed",
);
export const useSidebarState = sidebarStore.useValue;
export const setSidebarState = sidebarStore.set;
