"use client";

import { createContext, use, useContext, type ReactNode } from "react";

export interface Identity {
  name: string;
  detail: string;
}

type IdentityPromise = Promise<Identity | null>;

const IdentityContext = createContext<IdentityPromise | null>(null);

/** Distribue l'identité lue côté serveur (compte de démonstration du rôle courant). */
export function IdentityProvider({ promise, children }: { promise: IdentityPromise; children: ReactNode }) {
  return <IdentityContext value={promise}>{children}</IdentityContext>;
}

/** Identité de la personne connectée, ou `null` si inconnue. Suspend : à appeler sous un Suspense. */
export function useIdentity(): Identity | null {
  const promise = useContext(IdentityContext);
  return promise ? use(promise) : null;
}
