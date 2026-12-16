"use client";

import { Suspense } from "react";
import { Skeleton } from "@/ui/Skeleton";
import { useIdentity } from "./Identity";

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function Content() {
  const identity = useIdentity();
  if (!identity) return null;
  const [role, ...rest] = identity.detail.split(", ");
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span aria-hidden className="mb-3 grid size-20 place-items-center rounded-full bg-[#fdd9d0] text-2xl font-medium text-[#8f2a14]">
        {initialsOf(identity.name)}
      </span>
      <p className="font-semibold">{identity.name}</p>
      <p className="text-sm text-fg-muted">{role}</p>
      {rest.length ? <p className="text-sm text-fg-muted">{rest.join(", ")}</p> : null}
    </div>
  );
}

/** Carte d'identité de la personne connectée, en tête de la colonne de gauche de l'accueil. */
export function ProfileCard() {
  return (
    <section aria-label="Mon profil" className="rounded-lg border border-border bg-surface px-5 py-6">
      <Suspense fallback={<Skeleton className="mx-auto h-36 w-40" />}>
        <Content />
      </Suspense>
    </section>
  );
}
