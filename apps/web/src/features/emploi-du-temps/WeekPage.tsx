import { CalendarOff, Clock, UsersRound } from "lucide-react";
import { Suspense } from "react";
import { getContext, type ServerContext } from "@/server/context";
import { getModule, type ModuleId } from "@/modules/registry";
import { loadDeadlinesBetween } from "@/server/rendus";
import { Card, EmptyState, LinkButton, Skeleton, SkeletonGroup, StatusIcon } from "@/ui";
import { addDays, formatDayLong, formatTime, isoWeek, isValidYmd, parisParts, weekStart } from "./dates";
import { findSessionDay, getFilterOptions, getOwnGroupIds, isChief, isManager, loadCourseChoices, loadWeek } from "./queries";
import { AjouterSeance } from "./SeanceManuelle";
import type { DetailLinks, EditorConfig } from "./SessionDetail";
import { WeekFilters } from "./WeekFilters";
import { VueSwitch } from "./VueSwitch";
import { WeekView } from "./WeekView";

export type RawSearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function moduleAvailable(id: ModuleId, ctx: Pick<ServerContext, "role">) {
  const m = getModule(id);
  return m.enabled && m.roles.includes(ctx.role);
}

export function detailLinks(ctx: Pick<ServerContext, "role">): DetailLinks {
  return {
    cours: moduleAvailable("cours", ctx),
    materiel: moduleAvailable("materiel", ctx),
    salles: moduleAvailable("salles", ctx),
    previsionnel: moduleAvailable("previsionnel", ctx),
  };
}

export function WeekSkeleton() {
  return (
    <SkeletonGroup label="Chargement de la semaine">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-11 w-full max-w-md" />
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      </div>
    </SkeletonGroup>
  );
}

/** Consultation d'une semaine (planning publié, ou brouillon quand `draftId` est fourni). */
export function WeekPage(props: { basePath: string; searchParams: Promise<RawSearchParams>; draftId?: string; editorMode?: boolean }) {
  return (
    <Suspense fallback={<WeekSkeleton />}>
      <WeekPageContent {...props} />
    </Suspense>
  );
}

async function WeekPageContent({ basePath, searchParams, draftId, editorMode }: { basePath: string; searchParams: Promise<RawSearchParams>; draftId?: string; editorMode?: boolean }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const manager = isManager(ctx);
  const today = parisParts(new Date()).ymd;
  const seanceId = first(sp.seance);
  let requested = first(sp.semaine);
  // Lien entrant `?seance=<id>` : ouvre la semaine de la séance puis son détail.
  if (!isValidYmd(requested) && seanceId) requested = (await findSessionDay(ctx, seanceId, draftId)) ?? undefined;
  const monday = weekStart(isValidYmd(requested) ? requested : today);
  const view = first(sp.vue) === "liste" ? "liste" : "grille";
  const filters = { groupe: first(sp.groupe), enseignant: first(sp.enseignant), salle: first(sp.salle), type: first(sp.type) };
  const all = first(sp.tous) === "1";

  const [data, options, ownGroups, rendus] = await Promise.all([
    loadWeek(ctx, { monday, filters, all, draftId }),
    getFilterOptions(ctx),
    ctx.role === "etudiant" ? getOwnGroupIds(ctx) : Promise.resolve([] as string[]),
    draftId ? Promise.resolve([]) : loadDeadlinesBetween(ctx, monday, addDays(monday, 6)),
  ]);
  // Les rendus et évaluations apparaissent en tête de leur jour, comme dans un agenda.
  for (const r of rendus) data.days.find((d) => d.ymd === r.ymd)?.notices.push(`${r.kindLabel} : ${r.title}`);

  const civil = isoWeek(monday);
  const groupOptions = (ctx.role === "etudiant" ? options.groups.filter((g) => ownGroups.includes(g.id)) : options.groups).map((g) => ({ id: g.id, label: g.name }));
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(filters)) if (v) params[k] = v;
  if (all) params.tous = "1";

  const personal = ctx.role === "enseignant" && !all && !filters.groupe && !filters.enseignant && !filters.salle;
  // Sur l'emploi du temps publié, le responsable peut déplacer, annuler et ajouter des séances ; sur un brouillon, seulement déplacer.
  const editor: EditorConfig | undefined = manager && (editorMode || !draftId) ? { rooms: options.rooms, cancellable: !draftId } : undefined;
  const courseChoices = manager && !draftId ? await loadCourseChoices(ctx) : [];

  const weekTitle = (
    <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold" aria-live="polite">
      <span>{periodeSemaine(monday, addDays(monday, 6))}</span>
      <span className="text-sm font-normal text-fg-muted">
        semaine {civil.week}
        {data.trainingWeek ? ` · S${data.trainingWeek.period.replace(/^S/, "")}, semaine ${data.trainingWeek.number}` : ""}
      </span>
    </h2>
  );

  if (data.noGroup) {
    return (
      <EmptyState
        icon={UsersRound}
        title="Aucun groupe ne vous est affecté"
        description="Sans groupe de TD ou de TP, votre emploi du temps ne peut pas être affiché. Contactez le secrétariat pédagogique de votre département pour être affecté à un groupe."
      />
    );
  }

  if (!data.anyPublished && !draftId) {
    return (
      <EmptyState
        icon={CalendarOff}
        title="L’emploi du temps du semestre n’est pas encore publié"
        description="Vous serez averti dès sa mise en ligne. Les semaines déjà publiées apparaissent ici automatiquement."
        action={manager ? <LinkButton href="/emploi-du-temps/brouillons">Voir les brouillons</LinkButton> : undefined}
      />
    );
  }

  const keep: Record<string, string> = all ? { tous: "1" } : {};
  const allLink = `${basePath}?${new URLSearchParams({ semaine: monday, vue: view, ...(personal ? { tous: "1" } : {}) }).toString()}`;

  return (
    <div className="flex flex-col gap-4">
      {data.enterpriseNotice ? (
        <Card title="Semaine en entreprise" headingLevel={3}>
          <p className="flex items-start gap-2">
            <StatusIcon tone="info" className="mt-1 size-4" />
            <span>
              {data.enterpriseNotice} Les séances de ces groupes ne sont pas planifiées cette semaine-là. Semaine civile {civil.week}
              {data.trainingWeek ? `, semaine ${data.trainingWeek.number} du semestre ${data.trainingWeek.period}` : ""}.
            </span>
          </p>
        </Card>
      ) : null}

      <WeekView
        heading={weekTitle}
        vueSwitch={<VueSwitch current="semaine" ymd={monday} />}
        emptyState={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface px-5 py-4">
            <Clock aria-hidden className="size-5 shrink-0 text-fg-muted" />
            <p>
              <span className="font-medium">Aucune séance cette semaine.</span>{" "}
              <span className="text-fg-muted">
                {data.nextSession
                  ? `Prochaine séance le ${formatDayLong(data.nextSession.ymd)} à ${formatTime(data.nextSession.minute)}.`
                  : data.firstSessionYmd
                    ? "Plus aucune séance planifiée après cette semaine."
                    : "Aucune séance ne correspond à cette sélection."}
              </span>
            </p>
            {data.nextSession ? (
              <LinkButton variant="secondary" className="sm:ml-auto" href={`${basePath}?${new URLSearchParams({ ...params, semaine: weekStart(data.nextSession.ymd), vue: view }).toString()}`}>
                Aller à cette semaine
              </LinkButton>
            ) : null}
          </div>
        }
        extra={
          <>
            {ctx.role === "enseignant" && (personal || all) ? (
              <LinkButton variant="secondary" href={personal ? allLink : `${basePath}?${new URLSearchParams({ semaine: monday, vue: view }).toString()}`}>
                {personal ? "Toutes les séances" : "Mes séances"}
              </LinkButton>
            ) : null}
      {manager && !draftId ? (
              <AjouterSeance
                choix={{
                  cours: courseChoices,
                  salles: options.rooms.map((r) => ({ id: r.id, label: `${r.name} (${r.capacity} places)` })),
                  groupes: groupOptions,
                  enseignants: options.teachers.map((t) => ({ id: t.id, label: t.name })),
                }}
              />
            ) : null}

            <WeekFilters
              basePath={basePath}
              monday={monday}
              view={view}
              values={filters}
              keep={keep}
              groups={groupOptions}
              teachers={ctx.role === "etudiant" ? undefined : options.teachers.map((t) => ({ id: t.id, label: t.name }))}
              rooms={ctx.role === "etudiant" ? undefined : options.rooms.map((r) => ({ id: r.id, label: r.name }))}
            />
          </>
        }
        key={seanceId ?? "semaine"}
        basePath={basePath}
        params={params}
        monday={monday}
        view={view}
        sessions={data.sessions}
        days={data.days}
        links={detailLinks(ctx)}
        editor={editor}
        validator={isChief(ctx)}
        initialOpenId={seanceId && data.sessions.some((x) => x.id === seanceId) ? seanceId : undefined}
      />
    </div>
  );
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « 14 – 20 décembre 2026 », « 28 décembre 2026 – 3 janvier 2027 » : la période en une ligne courte. */
function periodeSemaine(debut: string, fin: string): string {
  const [ya, ma, da] = debut.split("-").map(Number);
  const [yb, mb, db] = fin.split("-").map(Number);
  if (ya === yb && ma === mb) return `${da} – ${db} ${MOIS[mb - 1]} ${yb}`;
  if (ya === yb) return `${da} ${MOIS[ma - 1]} – ${db} ${MOIS[mb - 1]} ${yb}`;
  return `${da} ${MOIS[ma - 1]} ${ya} – ${db} ${MOIS[mb - 1]} ${yb}`;
}
