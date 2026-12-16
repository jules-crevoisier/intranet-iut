import { ArrowLeft, ArrowRight, BookOpen, CalendarX, MapPin, Package, PencilLine } from "lucide-react";
import { formatDayLong, formatRange, parisParts } from "@/features/emploi-du-temps/dates";
import { IconChip } from "@/ui/IconChip";
import { getContext } from "@/server/context";
import { Breadcrumbs, Card, EmptyState, Link, LinkButton, StatusBadge } from "@/ui";
import { seesDrafts } from "./access";
import { LinkSessionForm } from "./LinkSessionForm";
import { Denied, Missing } from "./Denied";
import { formatDateTime, sessionKindLabels } from "./format";
import { extractMateriel, parseMarkdown } from "./markdown";
import { PageBody, SommaireBlock } from "./PageReader";
import { getSessionDay } from "./queries";
import { buildTree, flattenTree } from "./tree";

const kindTint: Record<string, string> = {
  CM: "bg-tint-violet text-tint-violet-fg",
  TD: "bg-tint-sky text-tint-sky-fg",
  TP: "bg-tint-mint text-tint-mint-fg",
  SAE: "bg-tint-sand text-tint-sand-fg",
  PTUT: "bg-tint-sand text-tint-sand-fg",
  EVALUATION: "bg-tint-rose text-tint-rose-fg",
};
const kindSolidChip: Record<string, string> = { CM: "bg-[#5b3ae0]", TD: "bg-[#1a64b8]", TP: "bg-[#0f7a4a]", SAE: "bg-[#a85600]", PTUT: "bg-[#a85600]", EVALUATION: "bg-[#b8275e]" };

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
  const kind = sessionKindLabels[d.session.kind] ?? "Séance";
  const materiel = d.page ? extractMateriel(parseMarkdown(d.page.contentMd)) : [];

  const a = parisParts(d.session.startsAt);
  const z = parisParts(d.session.endsAt);
  const range = formatRange(a.minute, z.minute);
  const tint = kindTint[d.session.kind] ?? "bg-surface-muted text-fg";
  const solid = kindSolidChip[d.session.kind] ?? "bg-[#57536a]";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: "Cours", href: "/cours" },
          { label: "Cours du jour", href: `/cours/seance/${d.session.id}` },
        ]}
      />
      <section aria-labelledby="titre-seance" className={`flex flex-col gap-5 rounded-[var(--radius-lg)] p-5 md:p-7 ${tint}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex flex-wrap items-center gap-2.5 font-semibold">
            <span className={`inline-flex h-8 items-center rounded-full px-3 text-sm font-bold text-white ${solid}`}>{kind}</span>
            <span className="first-letter:uppercase">{formatDayLong(a.ymd, true)}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {d.prevSessionId ? (
              <LinkButton href={`/cours/seance/${d.prevSessionId}`} className="bg-bg">
                <ArrowLeft aria-hidden />
                Séance précédente
              </LinkButton>
            ) : null}
            {d.nextSessionId ? (
              <LinkButton href={`/cours/seance/${d.nextSessionId}`} className="bg-bg">
                Séance suivante
                <ArrowRight aria-hidden />
              </LinkButton>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[2rem] font-extrabold leading-none tracking-tight tabular-nums md:text-[2.75rem]">{range}</p>
          <h1 id="titre-seance" className="text-2xl font-extrabold leading-tight text-fg md:text-[2rem]">
            {d.courseLabel}
          </h1>
          {d.session.title ? <p className="text-lg font-semibold text-fg">{d.session.title}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {d.room ? (
            <Link href={`/salles/${d.room.id}`} variant="quiet" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-bg px-4 font-semibold text-fg! no-underline shadow-raise data-[hovered]:bg-surface-hover">
              <MapPin aria-hidden className="size-4" />
              {d.room.name}
            </Link>
          ) : null}
          <Link href={`/previsionnel/matieres/${d.courseId}`} variant="quiet" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-bg px-4 font-semibold text-fg! no-underline shadow-raise data-[hovered]:bg-surface-hover">
            <BookOpen aria-hidden className="size-4" />
            Fiche de la matière
          </Link>
          {isTeam ? (
            <Link href={`/materiel/besoins/${d.session.id}`} variant="quiet" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-bg px-4 font-semibold text-fg! no-underline shadow-raise data-[hovered]:bg-surface-hover">
              <Package aria-hidden className="size-4" />
              Déclarer du matériel
            </Link>
          ) : null}
          {space?.canManage && d.page ? (
            <LinkButton variant="primary" href={`/cours/${space.space.id}/${d.page.id}/editer`}>
              <PencilLine aria-hidden />
              Préparer cette séance
            </LinkButton>
          ) : null}
        </div>
      </section>

      {d.needs.length > 0 || materiel.length > 0 ? (
        <section aria-labelledby="titre-materiel" className="flex flex-col gap-3 rounded-lg bg-tint-sand p-5 text-tint-sand-fg">
          <h2 id="titre-materiel" className="flex items-center gap-3 text-lg font-bold text-fg">
            <IconChip icon={Package} solid="bg-[#bf6200]" size="sm" />
            Matériel pour cette séance
          </h2>
          {d.needs.length > 0 ? (
            <ul className="flex flex-col gap-1.5 text-fg">
              {d.needs.map((n) => (
                <li key={n.id}>
                  <Link href={`/materiel/emprunter?besoin=${n.id}`} className="font-semibold">
                    {n.categoryName}
                  </Link>
                  <span className="text-fg-muted"> : à emprunter avant le {formatDateTime(n.deadline)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {materiel.length > 0 ? <p className="text-fg">À prévoir : {materiel.map((m) => m.label).join(", ")}.</p> : null}
        </section>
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
          <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
            <aside aria-label="Navigation du cours" className="min-w-0">
              <SommaireBlock space={space} currentId={d.page.id} sessionId={d.session.id} />
            </aside>
            <div className="flex min-w-0 flex-col gap-5 rounded-lg bg-surface p-5 shadow-raise md:p-10">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-[1.75rem] font-extrabold leading-tight">{d.page.title}</h2>
                {!d.page.published ? <StatusBadge tone="warning">Brouillon, visible de l’équipe seulement</StatusBadge> : null}
                {d.pageSource === "parametre" ? <StatusBadge tone="info">Page choisie dans l’adresse, différente du lien de la séance</StatusBadge> : null}
              </div>
              <PageBody page={d.page} sessionId={d.session.id} isTeam={isTeam} />
            </div>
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
