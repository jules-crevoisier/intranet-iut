import { Suspense } from "react";
import { getContext } from "@/server/context";
import { SectionNav, Skeleton } from "@/ui";
import { canReadDrafts } from "./queries";

export type EdtSection = "semaine" | "mois" | "agenda" | "brouillons" | "journal" | "diffusion";

async function Links({ current }: { current: EdtSection }) {
  const ctx = await getContext();
  const items: { id: EdtSection; label: string; href: string }[] = [
    { id: "semaine", label: ctx.role === "etudiant" || ctx.role === "enseignant" ? "Ma semaine" : "Semaine", href: "/emploi-du-temps" },
    { id: "mois", label: "Mois", href: "/emploi-du-temps/mois" },
    { id: "agenda", label: "Agenda des rendus", href: "/emploi-du-temps/agenda" },
    ...(canReadDrafts(ctx) ? [{ id: "brouillons" as const, label: "Brouillons et génération", href: "/emploi-du-temps/brouillons" }] : []),
    { id: "journal", label: "Journal des changements", href: "/emploi-du-temps/journal" },
    { id: "diffusion", label: "Abonnement au calendrier (ICS)", href: "/emploi-du-temps/diffusion" },
  ];
  return <SectionNav label="Sections de l’emploi du temps" items={items.map((i) => ({ href: i.href, label: i.label, current: i.id === current }))} />;
}

/** Navigation interne du module, adaptée au rôle. */
export function EdtNav({ current }: { current: EdtSection }) {
  return (
    <Suspense fallback={<Skeleton className="h-11 w-full max-w-xl" />}>
      <Links current={current} />
    </Suspense>
  );
}
