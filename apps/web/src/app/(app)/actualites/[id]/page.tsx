import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Pin } from "lucide-react";
import { Chargement } from "@/features/administration/commun/Chargement";
import { paragraphes } from "@/features/portail/format";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { loadAnnouncement } from "@/server/portail";
import { Breadcrumbs, LinkButton } from "@/ui";
import { BoutonInteret, MotCle } from "@/features/portail/BoutonsActualite";
import { PastilleCategorie } from "@/features/portail/ListeActualites";
import { loadFollowedTags } from "@/server/portail";

export const metadata: Metadata = { title: "Annonce" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  assertModuleEnabled("actualites");
  return (
    <Suspense fallback={<Chargement label="Chargement de l’annonce" />}>
      <Annonce params={params} />
    </Suspense>
  );
}

async function Annonce({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, ctx] = await Promise.all([params, getContext()]);
  const [a, suivis] = await Promise.all([loadAnnouncement(ctx, id), loadFollowedTags(ctx)]);
  if (!a) notFound();
  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumbs items={[{ label: "Ma journée", href: "/" }, { label: "Actualités", href: "/actualites" }, { label: a.title, href: `/actualites/${a.id}` }]} />
        <h1 className="text-2xl font-semibold leading-tight tracking-tight md:text-[1.75rem]">{a.title}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-fg-muted">
          <PastilleCategorie id={a.category} />
          {a.pinned ? (
            <span className="inline-flex items-center gap-1 font-medium text-fg">
              <Pin aria-hidden className="size-4" />
              Épinglée
            </span>
          ) : null}
          <span>{a.author}</span>
          <span>Publiée {a.dateLabel === "aujourd’hui" || a.dateLabel === "hier" ? a.dateLabel : `le ${a.dateLabel}`}</span>
        </p>
      </div>
      <div className="flex flex-col gap-4 text-[1.0625rem] leading-relaxed">
        {paragraphes(a.body).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <BoutonInteret id={a.id} actif={a.interestedByMe} nombre={a.interested} />
        {a.tags.map((t) => (
          <MotCle key={t} tag={t} suivi={suivis.includes(t)} href={`/actualites?tag=${encodeURIComponent(t)}`} />
        ))}
      </div>
      <div>
        <LinkButton href="/actualites">Retour aux actualités</LinkButton>
      </div>
    </article>
  );
}
