"use client";

import type { Role } from "@/modules/registry";
import { roles } from "@/modules/registry";
import { createLocalStore } from "./local-store";

const store = createLocalStore<Role>(
  "iut-role",
  "enseignant",
  (v): v is Role => (roles as readonly string[]).includes(v),
);

/** Rôle de démonstration courant (simule le retour du SSO). */
export const useRole = store.useValue;
export const setRole = store.set;

const sidebarStore = createLocalStore<"open" | "collapsed">(
  "iut-sidebar",
  "open",
  (v): v is "open" | "collapsed" => v === "open" || v === "collapsed",
);
export const useSidebarState = sidebarStore.useValue;
export const setSidebarState = sidebarStore.set;
