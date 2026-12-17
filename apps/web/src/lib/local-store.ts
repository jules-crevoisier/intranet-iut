"use client";

import { useSyncExternalStore } from "react";

/**
 * Petit magasin persistant (localStorage) lisible côté React sans erreur
 * d'hydratation : le serveur et le premier rendu utilisent la valeur par défaut.
 */
export function createLocalStore<T extends string>(key: string, fallback: T, isValid: (v: string) => v is T) {
  const listeners = new Set<() => void>();

  function read(): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw !== null && isValid(raw) ? raw : fallback;
    } catch {
      return fallback;
    }
  }

  function set(value: T) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* stockage indisponible : on ignore */
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  function useValue(): T {
    return useSyncExternalStore(subscribe, read, () => fallback);
  }

  return { useValue, set, read };
}
