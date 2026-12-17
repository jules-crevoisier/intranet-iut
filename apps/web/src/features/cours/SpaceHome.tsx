import { Archive, BookOpen, CopyPlus, TriangleAlert } from "lucide-react";
import { getContext } from "@/server/context";
import { seesDrafts, versionLabels } from "./access";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge } from "@/ui";
import { Denied, Missing } from "./Denied";
import { getSpace } from "./queries";
import { SeancesCoursCard } from "./SeancesCoursCard";
import { chargerSeancesCours } from "./seances-cours";
import { Sommaire } from "./Sommaire";
import { TocOrganizer } from "./TocOrganizer";
import { buildTree, flattenTree } from "./tree";

export async function SpaceHome({ params }: { params: Promise<{ spaceId: string }> }) {
  const { spaceId } = await params;
  const ctx = await getContext();
  const res = await getSpace(ctx, spaceId);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing what="Cet espace de cours" />;
  const d = res.data;
  const isTeam = seesDrafts(d.relation);
  const first = flattenTree(buildTree(d.pages.filter((p) => p.live || isTeam)))[0];
  const hasLead = d.staff.some((s) => s.lead);
  // L'équipe voit l'avancement du cours ; un enseignant voit ses propres séances.
  const seances = isTeam ? await chargerSeancesCours(ctx, d.course.id, ctx.dbRole === "ENSEIGNANT") : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${d.course.code} ${d.course.title}`}
        description={`${d.course.programName}, semestre ${d.course.periodCode}, année universitaire ${d.course.yearLabel}`}
        breadcrumbs={[
          { label: "Cours", href: "/cours" },
          { label: d.course.code, href: `/cours/${d.space.id}` },
        ]}
        actions={
          <>
            {first ? (
              <LinkButton href={`/cours/${d.space.id}/${first.id}`} variant="primary">
                <BookOpen aria-hidden />
                Commencer la lecture
              </LinkButton>
            ) : null}
            {isTeam ? (
              <LinkButton href={`/cours/${d.space.id}/versions`}>
                <CopyPlus aria-hidden />
                Versions et duplication
              </LinkButton>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={d.status === "ACTIVE" ? "success" : d.status === "ARCHIVEE" ? "neutral" : "info"}>{versionLabels[d.status]}</StatusBadge>
        {isTeam && !hasLead ? <StatusBadge tone="warning">Ce cours n’a pas de responsable</StatusBadge> : null}
      </div>

      {d.status === "ARCHIVEE" ? (
        <div role="note" className="flex items-start gap-3 rounded-lg border border-border bg-surface-muted p-4">
          <Archive aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-muted" />
          <p>
            Version archivée de l’année {d.course.yearLabel}.{" "}
            {d.activeSpaceId ? (
              <>
                Version active : <Link href={`/cours/${d.activeSpaceId}`}>année {d.currentYearLabel}</Link>.
              </>
            ) : (
              "Aucune version active n’existe pour l’année en cours."
            )}{" "}
            La modification est désactivée.
          </p>
        </div>
      ) : null}
      {d.status === "A_VENIR" ? (
        <div role="note" className="flex items-start gap-3 rounded-lg border border-border bg-accent-soft p-4 text-accent-soft-fg">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p>Version de l’année {d.course.yearLabel} : elle reste invisible des étudiants tant qu’elle n’est pas devenue la version active.{d.canManage ? " Vous pouvez l’activer depuis « Versions et duplication »." : ""}</p>
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card title="Sommaire">
          {d.pages.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              headingLevel={3}
              title={d.canManage ? "Ce cours est vide" : "Le contenu sera publié par l’équipe pédagogique"}
              description={d.canManage ? "Commencez par un chapitre, ou dupliquez l’année précédente." : undefined}
              action={
                d.canManage ? (
                  <LinkButton href={`/cours/${d.space.id}/versions`}>Dupliquer l’année précédente</LinkButton>
                ) : undefined
              }
            />
          ) : (
            <Sommaire spaceId={d.space.id} pages={d.pages} showStatus={isTeam} />
          )}
        </Card>

        <div className="flex flex-col gap-6">
          {seances ? <SeancesCoursCard data={seances} /> : null}
          <Card title="Équipe pédagogique">
            {d.staff.length === 0 ? (
              <p className="text-fg-muted">Aucun intervenant n’est rattaché à cette matière.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {d.staff.map((s) => (
                  <li key={s.name}>
                    {s.name}
                    {s.lead ? <span className="text-fg-muted"> (responsable)</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Années">
            <ul className="flex flex-col gap-1.5">
              <li>
                <span className="font-medium">{d.course.yearLabel}</span> : {versionLabels[d.status]} (cette page)
              </li>
              {d.source ? (
                <li>
                  Dupliquée depuis <Link href={`/cours/${d.source.spaceId}`}>l’année {d.source.yearLabel}</Link>
                </li>
              ) : null}
              {d.archives.map((a) => (
                <li key={a.spaceId}>
                  <Link href={`/cours/${a.spaceId}`}>{a.yearLabel}</Link> : {versionLabels[a.status]}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {d.canManage ? (
        <Card title="Organiser le cours">
          <TocOrganizer spaceId={d.space.id} pages={d.pages.map((p) => ({ id: p.id, parentId: p.parentId, position: p.position, title: p.title, published: p.published, scheduled: p.published && !p.live }))} />
        </Card>
      ) : null}
    </div>
  );
}
