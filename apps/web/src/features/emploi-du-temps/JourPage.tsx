import { VueSwitch } from "./VueSwitch";
import { ChevronLeft, ChevronRight, MapPin, Users } from "lucide-react";
import { Suspense } from "react";
import { NotesJour } from "@/features/agenda/NotesJour";
import { campusTint, solidOf } from "@/features/agenda/couleurs";
import { getContext, inTenant } from "@/server/context";
import { loadCampusDays, loadDeadlinesBetween } from "@/server/rendus";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { Skeleton } from "@/ui";
import { addDays, formatDayLong, formatRange, isValidYmd, parisParts, weekStart } from "./dates";
import { kindShort, roomLabel } from "./labels";
import { loadWeek } from "./queries";
import { stateLabels } from "./types";

const BASE = "/emploi-du-temps/jour";
type Params = Record<string, string | string[] | undefined>;

export function JourPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[30rem] w-full" />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

/** Vue d'un jour : séances (avec enseignant et salle), rendus qui tombent ce jour-là, évènements de l'établissement, notes personnelles. */
async function Contenu({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const today = parisParts(new Date()).ymd;
  const jour = isValidYmd(typeof sp.date === "string" ? sp.date : undefined) ? (sp.date as string) : today;
  const [semaine, rendus, campus, notes] = await Promise.all([
    loadWeek(ctx, { monday: weekStart(jour), filters: {}, all: false }),
    loadDeadlinesBetween(ctx, jour, jour),
    loadCampusDays(ctx, jour, jour),
    inTenant(ctx, (tx) => tx.agendaNote.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId, day: jour }, orderBy: { createdAt: "asc" }, select: { id: true, text: true } })),
  ]);
  const seances = semaine.sessions.filter((s) => s.ymd === jour).sort((a, b) => a.startMinute - b.startMinute);
  const notice = semaine.days.find((d) => d.ymd === jour)?.notices ?? [];
  return (
    <section aria-labelledby="titre-jour" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titre-jour" className="text-2xl font-bold first-letter:uppercase" aria-live="polite">
          {formatDayLong(jour, true)}
        </h2>
        <div className="flex items-center gap-1">
          <Link href={`${BASE}?date=${addDays(jour, -1)}`} variant="quiet" aria-label="Jour précédent" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <Link href={BASE} variant="quiet" className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold data-[hovered]:bg-surface-hover">
            Aujourd’hui
          </Link>
          <Link href={`${BASE}?date=${addDays(jour, 1)}`} variant="quiet" aria-label="Jour suivant" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
          <span className="ml-2">
            <VueSwitch current="jour" ymd={jour} />
          </span>
        </div>
      </div>
      {campus.map((c) => (
        <p key={c.id} className={cn("rounded-md px-3 py-2 font-semibold", campusTint[c.kind] ?? campusTint.AUTRE)}>
          {c.title}
        </p>
      ))}
      {notice.map((n) => (
        <p key={n} className="text-fg-muted">
          {n}
        </p>
      ))}
      <div>
        <h3 className="mb-2 text-lg font-semibold">Séances</h3>
        {seances.length === 0 ? (
          <p className="text-fg-muted">Aucune séance ce jour.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {seances.map((s) => (
              <li key={s.id}>
                <Link href={`/emploi-du-temps?semaine=${weekStart(jour)}&seance=${s.id}`} variant="quiet" className="flex min-h-11 flex-col gap-1 rounded-lg border border-border bg-surface-muted p-3 no-underline">
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    <span className="font-semibold tabular-nums">{formatRange(s.startMinute, s.endMinute)}</span>
                    <span className="font-semibold">
                      {kindShort[s.kind] ?? s.kind}, {s.courseTitle}
                    </span>
                    {stateLabels(s).map((st) => (
                      <span key={st} className="font-medium text-danger-fg">
                        {st}
                      </span>
                    ))}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin aria-hidden className="size-4" />
                      {s.room ? roomLabel(s.room.name) : "Sans salle"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users aria-hidden className="size-4" />
                      {[...s.groups.map((g) => g.name), ...s.teachers.map((t) => t.name)].join(", ") || "Sans groupe"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-lg font-semibold">Rendus et évaluations</h3>
        {rendus.length === 0 ? (
          <p className="text-fg-muted">Aucun rendu ce jour-là.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rendus.map((x) => (
              <li key={x.id} className="flex gap-3 rounded-lg border border-border bg-surface-muted p-3">
                <span aria-hidden className={cn("mt-1.5 size-3 shrink-0 rounded-full", solidOf(x.kind))} />
                <span className="flex flex-col">
                  <span className="font-semibold">{x.title}</span>
                  <span className="text-sm text-fg-muted">
                    {x.kindLabel} · {x.courseCode} {x.course}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">Mes notes du jour</h3>
        <NotesJour jour={jour} libelle={formatDayLong(jour)} notes={notes.map((n) => ({ id: n.id, texte: n.text }))} avecLibelle />
      </div>
    </section>
  );
}
