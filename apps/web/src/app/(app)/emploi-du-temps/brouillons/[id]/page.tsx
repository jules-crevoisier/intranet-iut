import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext } from "@/server/context";
import { Card, EmptyState, LinkButton, PageHeader, Skeleton, SkeletonGroup, StatusBadge } from "@/ui";
import { DraftActions } from "@/features/emploi-du-temps/DraftActions";
import { EdtNav } from "@/features/emploi-du-temps/EdtNav";
import { GenerationProgress } from "@/features/emploi-du-temps/GenerationProgress";
import { draftStatusLabels, draftStatusTones } from "@/features/emploi-du-temps/labels";
import { canReadDrafts, firstWeekOfDraft, isChief, isManager, loadDraft, loadDrafts } from "@/features/emploi-du-temps/queries";
import { ReportView } from "@/features/emploi-du-temps/ReportView";
import { WeekPage, type RawSearchParams } from "@/features/emploi-du-temps/WeekPage";

export const metadata: Metadata = { title: "Brouillon - Emploi du temps" };

async function Content({ id, searchParams }: { id: string; searchParams: Promise<RawSearchParams> }) {
  const ctx = await getContext();
  if (!canReadDrafts(ctx)) {
    return <EmptyState icon={Lock} title="Brouillons non accessibles avec votre rôle" description="La relecture des brouillons n’est pas accessible avec votre rôle." />;
  }
  const manager = isManager(ctx);
  const [draft, all] = await Promise.all([loadDraft(ctx, id), loadDrafts(ctx)]);
  if (!draft) notFound();
  const sp = await searchParams;
  const weekParam = Array.isArray(sp.semaine) ? sp.semaine[0] : sp.semaine;
  const first = weekParam ? null : await firstWeekOfDraft(ctx, id);
  const spWithWeek = Promise.resolve({ ...sp, ...(first ? { semaine: first } : {}) });

  const r = draft.report;
  const running = ["EN_ATTENTE", "EN_CALCUL"].includes(draft.status);
  const firstPublication = !all.some((d) => d.id !== draft.id && d.departmentId === draft.departmentId && d.periodCode === draft.periodCode && d.publishedAt);
  const canPublish = ["CALCULE", "VERIFIE"].includes(draft.status) && r.conforme === true && !r.stale;
  const title = `${draft.departmentName}, semestre ${draft.periodCode}, version ${draft.version}`;

  return (
    <div className="flex flex-col gap-8">
      <Card title={title} headingLevel={2} actions={<StatusBadge tone={draftStatusTones[draft.status] ?? "neutral"}>{draftStatusLabels[draft.status] ?? draft.status}</StatusBadge>}>
        <p className="text-fg-muted">
          {draft.sessionCount} séance(s) · graine {draft.seed} · moteur {draft.solverVersion}
          {draft.author ? ` · créé par ${draft.author}` : ""}
        </p>
        {running ? (
          <GenerationProgress draftId={draft.id} status={draft.status} startedAt={draft.job?.startedAt ?? null} limitSeconds={draft.job?.params?.seconds ?? null} />
        ) : (
          <DraftActions
            draftId={draft.id}
            status={draft.status}
            canPublish={canPublish}
            canReplay={Boolean(draft.job?.params)}
            isManager={manager}
            isChief={isChief(ctx)}
            firstPublication={firstPublication}
            summary={`${title} : ${draft.sessionCount} séances, ${r.conforme ? "aucune règle dure violée" : "rapport non conforme"}.`}
          />
        )}
        {draft.failure ? <p role="alert" className="font-medium text-danger-fg">{draft.failure}</p> : null}
      </Card>

      {r.explication ? (
        <section aria-labelledby="expl" className="flex flex-col gap-2">
          <h2 id="expl" className="text-xl font-semibold">Pourquoi aucune solution n’existe</h2>
          <p>{r.explication.message}</p>
          {r.explication.conflit.length ? (
            <>
              <p className="text-fg-muted">{r.explication.minimal ? "Ensemble minimal de contraintes en conflit :" : "Contraintes en conflit (ensemble non prouvé minimal) :"}</p>
              <ul className="list-disc pl-5">
                {r.explication.conflit.map((c, i) => (
                  <li key={i}>{c.libelle || c.regle}</li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="text-fg-muted">Assouplissez l’une de ces règles puis relancez la génération.</p>
        </section>
      ) : null}

      {!running && draft.status !== "ECHEC" ? (
        <section aria-labelledby="rapport" className="flex flex-col gap-3">
          <h2 id="rapport" className="text-xl font-semibold">Rapport de vérification</h2>
          <ReportView draft={draft} />
        </section>
      ) : null}

      {r.nonPlacees.length ? (
        <section aria-labelledby="nonplacees" className="flex flex-col gap-2">
          <h2 id="nonplacees" className="text-xl font-semibold">Séances non placées ({r.nonPlacees.length})</h2>
          <p className="text-fg-muted">Ces séances n’ont pas trouvé de créneau. Placez-les à la main depuis la semaine concernée ou relancez un calcul avec plus de temps.</p>
          <ul className="list-disc pl-5">
            {r.nonPlacees.map((n) => (
              <li key={n.id}>{n.label}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {!running && draft.sessionCount > 0 ? (
        <section aria-labelledby="editeur" className="flex flex-col gap-3">
          <h2 id="editeur" className="text-xl font-semibold">Éditeur : séances du brouillon</h2>
          <p className="text-fg-muted">
            {manager
              ? "Ouvrez une séance puis « Déplacer vers… » pour choisir un autre jour, une autre heure ou une autre salle. Les règles sont contrôlées à chaque changement : un déplacement qui viole une règle essentielle est refusé avec explication."
              : "Ouvrez une séance pour en voir le détail. Seul le responsable de l’emploi du temps modifie les séances."}
            {draft.status === "PUBLIE" ? " Ce planning est publié : tout changement est notifié aux personnes concernées et inscrit au journal." : ""}
          </p>
          <WeekPage basePath={`/emploi-du-temps/brouillons/${draft.id}`} searchParams={spWithWeek} draftId={draft.id} editorMode={manager} />
        </section>
      ) : null}
    </div>
  );
}

export default function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RawSearchParams> }) {
  assertModuleEnabled("emploi-du-temps");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Brouillon d’emploi du temps"
        description="Rapport de vérification, publication et édition des séances."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Emploi du temps", href: "/emploi-du-temps" }, { label: "Brouillons", href: "/emploi-du-temps/brouillons" }, { label: "Brouillon", href: "/emploi-du-temps/brouillons" }]}
        actions={<LinkButton variant="secondary" href="/emploi-du-temps/brouillons">Tous les brouillons</LinkButton>}
      />
      <EdtNav current="brouillons" />
      <Suspense fallback={<SkeletonGroup label="Chargement du brouillon"><Skeleton className="h-64 w-full" /></SkeletonGroup>}>
        <Resolved params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Resolved({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RawSearchParams> }) {
  const { id } = await params;
  return <Content id={id} searchParams={searchParams} />;
}
