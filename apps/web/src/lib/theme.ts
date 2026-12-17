"use client";

import { createLocalStore } from "./local-store";

export type ThemePreference = "system" | "light" | "dark";

export const themeLabels: Record<ThemePreference, string> = {
  system: "Suivre le système",
  light: "Clair",
  dark: "Sombre",
};

const store = createLocalStore<ThemePreference>(
  "iut-theme",
  "system",
  (v): v is ThemePreference => v === "system" || v === "light" || v === "dark",
);

export const useThemePreference = store.useValue;

export function setThemePreference(value: ThemePreference) {
  store.set(value);
  applyTheme(value);
}

export function applyTheme(value: ThemePreference) {
  const root = document.documentElement;
  if (value === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", value);
}

/** Script exécuté avant l'hydratation pour éviter un flash de thème. */
export const themeInitScript = `try{var t=localStorage.getItem("iut-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
