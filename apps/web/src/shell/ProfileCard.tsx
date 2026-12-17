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
    <div className="flex items-center gap-4">
      <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-[#fcd8d5] text-xl font-medium text-[#2f2f2f]">
        {initialsOf(identity.name)}
      </span>
      <div className="min-w-0">
        <p className="break-words font-semibold leading-snug">{identity.name}</p>
        <p className="text-sm text-fg-muted">{role}</p>
        {rest.length ? <p className="text-sm text-fg-muted">{rest.join(", ")}</p> : null}
      </div>
    </div>
  );
}

/** Identité de la personne connectée : en tête du bloc de gauche de l'accueil, au-dessus des accès rapides. */
export function ProfileCard() {
  return (
    <section aria-label="Mon profil" className="border-b border-border p-5">
      <Suspense fallback={<Skeleton className="h-14 w-full" />}>
        <Content />
      </Suspense>
    </section>
  );
}
