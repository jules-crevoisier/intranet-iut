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
    <div className="flex flex-col items-center text-center">
      <span
        aria-hidden
        className="mb-6 grid size-[5.75rem] place-items-center rounded-full border-[5px] border-white bg-[#fcd8d5] text-[2.25rem] font-light text-[#2f2f2f] outline outline-1 outline-[#f1e4e2]"
      >
        {initialsOf(identity.name)}
      </span>
      <p className="font-medium">{identity.name}</p>
      <p className="mt-0.5 text-sm text-fg-muted">{role}</p>
      {rest.length ? <p className="mt-4 text-sm text-fg-muted">{rest.join(", ")}</p> : null}
    </div>
  );
}

/** Carte d'identité de la personne connectée, en tête de la colonne de gauche de l'accueil. */
export function ProfileCard() {
  return (
    <section aria-label="Mon profil" className="rounded-lg border border-border bg-surface px-6 py-10">
      <Suspense fallback={<Skeleton className="mx-auto h-36 w-40" />}>
        <Content />
      </Suspense>
    </section>
  );
}
