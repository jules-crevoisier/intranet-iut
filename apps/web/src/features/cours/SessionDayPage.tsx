import { ArrowLeft, ArrowRight, CalendarX, PencilLine } from "lucide-react";
import { getContext } from "@/server/context";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge } from "@/ui";
import { seesDrafts } from "./access";
import { LinkSessionForm } from "./LinkSessionForm";
import { Denied, Missing } from "./Denied";
import { formatDateTime, formatTime, sessionKindLabels } from "./format";
import { extractMateriel, parseMarkdown } from "./markdown";
import { PageBody, SommaireBlock } from "./PageReader";
import { getSessionDay } from "./queries";
import { buildTree, flattenTree } from "./tree";

/**
 * Cours du jour : /cours/seance/<identifiant de séance>[?page=<identifiant de page>].
 * La page affichée est celle enregistrée sur la séance (Session.coursePageId) ; le paramètre `page`
 * permet de consulter une autre page du cours sans modifier le lien.
 */
export async function SessionDayPage({ params, searchParams }: { params: Promise<{ sessionId: string }>; searchParams: Promise<{ page?: string | string[] }> }) {
  const { sessionId } = await params;
  const sp = await searchParams;
  const pageParam = typeof sp.page === "string" ? sp.page : null;
  const ctx = await getContext();
  const res = await getSessionDay(ctx, sessionId, pageParam);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing what="Cette séance" />;
  const d = res.data;
  const space = d.space;
  const isTeam = space ? seesDrafts(space.relation) : false;
  const when = `${formatDateTime(d.session.startsAt)} à ${formatTime(d.session.endsAt)}`;
  const kind = sessionKindLabels[d.session.kind] ?? "Séance";
  const materiel = d.page ? extractMateriel(parseMarkdown(d.page.contentMd)) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Cours du jour : ${d.courseLabel}`}
        description={`${kind}${d.session.title ? ` « ${d.session.title} »` : ""}, ${when}`}
        breadcrumbs={[
          { label: "Cours", href: "/cours" },
          { label: "Cours du jour", href: `/cours/seance/${d.session.id}` },
        ]}
        actions={
          <>
            {d.prevSessionId ? (
              <LinkButton href={`/cours/seance/${d.prevSessionId}`}>
                <ArrowLeft aria-hidden />
                Séance précédente
              </LinkButton>
            ) : null}
            {d.nextSessionId ? (
              <LinkButton href={`/cours/seance/${d.nextSessionId}`}>
                Séance suivante
                <ArrowRight aria-hidden />
              </LinkButton>
            ) : null}
            {space?.canManage && d.page ? (
              <LinkButton variant="primary" href={`/cours/${space.space.id}/${d.page.id}/editer`}>
                <PencilLine aria-hidden />
                Préparer cette séance
              </LinkButton>
            ) : null}
          </>
        }
      />

      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {d.room ? (
          <li>
            Salle : <Link href={`/salles/${d.room.id}`}>{d.room.name}</Link>
          </li>
        ) : null}
        <li>
          Matière : <Link href={`/previsionnel/matieres/${d.courseId}`}>{d.courseLabel}</Link>
        </li>
        {isTeam ? (
          <li>
            <Link href={`/materiel/besoins/${d.session.id}`}>Déclarer du matériel pour cette séance</Link>
          </li>
        ) : null}
      </ul>
      {d.needs.length > 0 ? (
        <Card title="Matériel à emprunter pour cette séance">
          <ul className="flex flex-col gap-1.5">
            {d.needs.map((n) => (
              <li key={n.id}>
                <Link href={`/materiel/emprunter?besoin=${n.id}`}>{n.categoryName}</Link>
                <span className="text-fg-muted"> : à emprunter avant le {formatDateTime(n.deadline)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {!space || !d.page ? (
        <>
        <EmptyState
          icon={CalendarX}
          title="Aucun contenu n’est rattaché à cette séance"
          description={
            space
              ? isTeam
                ? "Associez une page du cours à cette séance ci-dessous, ou choisissez une page du sommaire pour l’afficher."
                : "L’équipe pédagogique n’a pas encore lié de page à cette séance. Le cours complet reste consultable."
              : "Cette matière n’a pas encore d’espace de cours."
          }
          action={space ? <LinkButton href={`/cours/${space.space.id}`}>Ouvrir le cours complet</LinkButton> : undefined}
        />
        {space && space.pages.length > 0 ? (
          <div className="max-w-xl rounded-lg border border-border bg-surface p-4">
            <SommaireBlock space={space} currentId="" sessionId={d.session.id} />
          </div>
        ) : null}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold">{d.page.title}</h2>
            {!d.page.published ? <StatusBadge tone="warning">Brouillon, visible de l’équipe seulement</StatusBadge> : null}
            {d.pageSource === "parametre" ? <StatusBadge tone="info">Page choisie dans l’adresse, différente du lien de la séance</StatusBadge> : null}
          </div>
          {materiel.length > 0 ? (
            <p className="text-sm text-fg-muted">
              Matériel à prévoir pour cette séance : {materiel.map((m) => m.label).join(", ")}.
            </p>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
            <aside aria-label="Navigation du cours" className="min-w-0">
              <SommaireBlock space={space} currentId={d.page.id} sessionId={d.session.id} />
            </aside>
            <PageBody page={d.page} sessionId={d.session.id} isTeam={isTeam} />
          </div>
        </>
      )}

      {space?.canManage && space.pages.length > 0 ? (
        <Card title="Page associée à la séance">
          <LinkSessionForm
            sessionId={d.session.id}
            pages={flattenTree(buildTree(space.pages)).map((p) => ({ id: p.id, label: `${"— ".repeat(p.depth)}${p.title}` }))}
            linkedPageId={d.linkedPageId}
            suggestion={d.suggestion}
          />
        </Card>
      ) : null}
    </div>
  );
}
