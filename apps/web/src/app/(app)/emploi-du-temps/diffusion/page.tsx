import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, PageHeader, Skeleton, SkeletonGroup } from "@/ui";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { IcsLinks, type IcsRow } from "@/features/emploi-du-temps/IcsLinks";
import { tokenFor } from "@/features/emploi-du-temps/ics-links";
import { getDepartments, getFilterOptions, getOwnGroupIds, seesAllPlannings } from "@/features/emploi-du-temps/queries";

export const metadata: Metadata = { title: "Abonnement au calendrier (ICS) - Emploi du temps" };

async function Links() {
  const ctx = await getContext();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const all = seesAllPlannings(ctx);
  const [options, departments, own] = await Promise.all([
    all ? getFilterOptions(ctx) : Promise.resolve(null),
    all ? getDepartments(ctx) : Promise.resolve([]),
    ctx.role === "etudiant" ? getOwnGroupIds(ctx) : Promise.resolve([] as string[]),
  ]);
  const ownGroups = ctx.role === "etudiant" ? (await getFilterOptions(ctx)).groups.filter((g) => own.includes(g.id)) : [];

  const wanted: { kind: IcsRow["kind"]; id: string; label: string }[] = [
    { kind: "personne", id: ctx.userId, label: "Mon calendrier" },
    ...ownGroups.map((g) => ({ kind: "groupe" as const, id: g.id, label: `Groupe ${g.name}` })),
    ...(options ? options.groups.map((g) => ({ kind: "groupe" as const, id: g.id, label: `Groupe ${g.name}` })) : []),
    ...(options ? options.rooms.map((r) => ({ kind: "salle" as const, id: r.id, label: `Salle ${r.name}` })) : []),
    ...departments.map((d) => ({ kind: "departement" as const, id: d.id, label: `Département ${d.name}` })),
  ];
  const rows: IcsRow[] = await inTenant(ctx, async (tx) => {
    const out: IcsRow[] = [];
    for (const w of wanted) {
      const { token, revoked } = await tokenFor(tx, ctx.organizationId, w.kind, w.id);
      out.push({ ...w, revoked, url: `${proto}://${host}/emploi-du-temps/ics/${token}.ics` });
    }
    return out;
  });
  if (!rows.length) return <EmptyState title="Aucun calendrier disponible" description="Aucun flux n’est ouvert pour votre profil." />;

  const mine = rows.filter((r) => r.kind === "personne");
  const groups = rows.filter((r) => r.kind === "groupe");
  const rooms = rows.filter((r) => r.kind === "salle");
  const depts = rows.filter((r) => r.kind === "departement");
  return (
    <div className="flex flex-col gap-6">
      <Card title="Comment s’abonner">
        <ol className="flex list-decimal flex-col gap-1.5 pl-5">
          <li>Copiez le lien du calendrier voulu.</li>
          <li>Dans votre application de calendrier, choisissez « Ajouter un calendrier par adresse » (ou « S’abonner »).</li>
          <li>Collez le lien. Les changements publiés apparaissent en moins de 15 minutes.</li>
        </ol>
        <p className="text-fg-muted">Ces liens sont personnels. Si l’un d’eux a été partagé par erreur, créez-en un nouveau : l’ancien est immédiatement refusé.</p>
      </Card>
      {mine.length ? (
        <section aria-labelledby="ics-mine" className="flex flex-col gap-3">
          <h2 id="ics-mine" className="text-xl font-semibold">Ma semaine</h2>
          <IcsLinks rows={mine} />
        </section>
      ) : null}
      {groups.length ? (
        <section aria-labelledby="ics-groupes" className="flex flex-col gap-3">
          <h2 id="ics-groupes" className="text-xl font-semibold">Groupes</h2>
          <IcsLinks rows={groups} />
        </section>
      ) : null}
      {rooms.length ? (
        <section aria-labelledby="ics-salles" className="flex flex-col gap-3">
          <h2 id="ics-salles" className="text-xl font-semibold">Salles</h2>
          <IcsLinks rows={rooms} />
        </section>
      ) : null}
      {depts.length ? (
        <section aria-labelledby="ics-depts" className="flex flex-col gap-3">
          <h2 id="ics-depts" className="text-xl font-semibold">Départements</h2>
          <IcsLinks rows={depts} />
        </section>
      ) : null}
    </div>
  );
}

export default function Page() {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Abonnement au calendrier (ICS)"
        description="Suivez votre emploi du temps dans l’application de calendrier de votre choix."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Abonnement", href: "/emploi-du-temps/diffusion" }]}
      />
      <EdtNav current="diffusion" />
      <Suspense fallback={<SkeletonGroup label="Chargement des liens"><Skeleton className="h-40 w-full" /></SkeletonGroup>}>
        <Links />
      </Suspense>
    </div>
  );
}
