import { Suspense } from "react";
import { getContext } from "@/server/context";
import { LinkButton, Skeleton } from "@/ui";
import { canReadDrafts } from "./queries";

export type EdtSection = "semaine" | "brouillons" | "journal" | "diffusion";

async function Links({ current }: { current: EdtSection }) {
  const ctx = await getContext();
  const items: { id: EdtSection; label: string; href: string }[] = [
    { id: "semaine", label: ctx.role === "etudiant" || ctx.role === "enseignant" ? "Ma semaine" : "Semaine", href: "/emploi-du-temps" },
    ...(canReadDrafts(ctx) ? [{ id: "brouillons" as const, label: "Brouillons et génération", href: "/emploi-du-temps/brouillons" }] : []),
    { id: "journal", label: "Journal des changements", href: "/emploi-du-temps/journal" },
    { id: "diffusion", label: "Abonnement au calendrier (ICS)", href: "/emploi-du-temps/diffusion" },
  ];
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((i) => (
        <li key={i.id}>
          <LinkButton variant={i.id === current ? "primary" : "secondary"} href={i.href} aria-current={i.id === current ? "page" : undefined}>
            {i.label}
          </LinkButton>
        </li>
      ))}
    </ul>
  );
}

/** Navigation interne du module, adaptée au rôle. */
export function EdtNav({ current }: { current: EdtSection }) {
  return (
    <nav aria-label="Sections de l’emploi du temps">
      <Suspense fallback={<Skeleton className="h-11 w-full max-w-xl" />}>
        <Links current={current} />
      </Suspense>
    </nav>
  );
}
