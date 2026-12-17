import { VueSwitch } from "@/features/emploi-du-temps/VueSwitch";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, formatDayLong, formatTime, parisParts, weekdayOf, weekStart } from "@/features/emploi-du-temps/dates";
import { loadWeek } from "@/features/emploi-du-temps/queries";
import type { SessionView } from "@/features/emploi-du-temps/types";
import { getContext, inTenant } from "@/server/context";
import { countdown, deadlineKindLabel, loadCampusDays, loadDeadlinesBetween, type DeadlineLine } from "@/server/rendus";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { NotesJour } from "./NotesJour";
import { campusTint, campusLabel, kindSolid, monthLong, solidOf } from "./couleurs";

const BASE = "/emploi-du-temps/mois";
const weekdays = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

function monthBounds(param: string | undefined, today: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  const year = m ? Number(m[1]) : Number(today.slice(0, 4));
  const month = m ? Number(m[2]) : Number(today.slice(5, 7));
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextFirst = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const last = addDays(nextFirst, -1);
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  return { year, month, first, last, prev, next };
}

/** Agenda du mois : rendus et évaluations en pastilles colorées, périodes de l'établissement en fond teinté. */
export async function AgendaMois({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const today = parisParts(new Date()).ymd;
  const b = monthBounds(typeof sp.mois === "string" ? sp.mois : undefined, today);
  // Grille du lundi précédant le 1er au dimanche suivant le dernier jour.
  const gridStart = addDays(b.first, 1 - weekdayOf(b.first));
  const gridEnd = addDays(b.last, 7 - weekdayOf(b.last));
  const lundis: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 7)) lundis.push(d);
  const [deadlines, campus, notesBrutes, semaines] = await Promise.all([
    loadDeadlinesBetween(ctx, gridStart, gridEnd),
    loadCampusDays(ctx, gridStart, gridEnd),
    inTenant(ctx, (tx) =>
      tx.agendaNote.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId, day: { gte: gridStart, lte: gridEnd } }, orderBy: { createdAt: "asc" }, select: { id: true, day: true, text: true } }),
    ),
    Promise.all(lundis.map((monday) => loadWeek(ctx, { monday, filters: {}, all: false }))),
  ]);
  const seancesParJour = new Map<string, SessionView[]>();
  for (const x of semaines.flatMap((w) => w.sessions)) if (!x.cancelled) seancesParJour.set(x.ymd, [...(seancesParJour.get(x.ymd) ?? []), x]);
  for (const l of seancesParJour.values()) l.sort((a, c) => a.startMinute - c.startMinute);
  const notesParJour = new Map<string, { id: string; texte: string }[]>();
  for (const n of notesBrutes) notesParJour.set(n.day, [...(notesParJour.get(n.day) ?? []), { id: n.id, texte: n.text }]);

  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  const byDay = new Map<string, DeadlineLine[]>();
  for (const x of deadlines) byDay.set(x.ymd, [...(byDay.get(x.ymd) ?? []), x]);
  const campusOf = (ymd: string) => campus.find((c) => c.startYmd <= ymd && ymd <= c.endYmd);
  const inMonth = deadlines.filter((x) => x.ymd >= b.first && x.ymd <= b.last);
  const usedKinds = [...new Set(deadlines.map((x) => x.kind))];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 2xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)]">
      <section aria-labelledby="titre-mois" className="flex flex-col gap-4 rounded-lg bg-surface p-4 border border-border md:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="titre-mois" className="text-2xl font-bold first-letter:uppercase">
            {monthLong[b.month - 1]} {b.year}
          </h2>
          <div className="flex items-center gap-1">
            <Link href={`${BASE}?mois=${b.prev}`} variant="quiet" aria-label="Mois précédent" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
              <ChevronLeft aria-hidden className="size-5" />
            </Link>
            <Link href={BASE} variant="quiet" className="inline-flex min-h-11 items-center rounded-md px-3 font-semibold data-[hovered]:bg-surface-hover">
              Aujourd’hui
            </Link>
            <Link href={`${BASE}?mois=${b.next}`} variant="quiet" aria-label="Mois suivant" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
              <ChevronRight aria-hidden className="size-5" />
            </Link>
            <span className="ml-2">
              <VueSwitch current="mois" ymd={`${b.year}-${String(b.month).padStart(2, "0")}-01`} />
            </span>
          </div>
        </div>

        <div role="table" aria-label={`Calendrier de ${monthLong[b.month - 1]} ${b.year}`} className="flex flex-col gap-1">
          <div role="row" className="grid grid-cols-7 gap-1">
            {weekdays.map((w) => (
              <span role="columnheader" key={w} className="px-2 py-1 text-base font-bold text-fg-muted">
                {w}
              </span>
            ))}
          </div>
          {Array.from({ length: days.length / 7 }, (_, wi) => (
            <div role="row" key={wi} className="grid grid-cols-7 gap-1">
              {days.slice(wi * 7, wi * 7 + 7).map((d) => {
                const items = byDay.get(d) ?? [];
                const ev = campusOf(d);
                const out = d < b.first || d > b.last;
                const isToday = d === today;
                return (
                  <div
                    role="cell"
                    key={d}
                    aria-label={`${formatDayLong(d)}${ev ? `, ${ev.title}` : ""}${(seancesParJour.get(d)?.length ?? 0) ? `, ${seancesParJour.get(d)!.length} séance${seancesParJour.get(d)!.length > 1 ? "s" : ""}` : ""}${items.length ? `, ${items.length} rendu${items.length > 1 ? "s" : ""}` : ""}`}
                    className={cn(
                      "flex min-h-28 flex-col gap-1 rounded-md border p-1.5 md:min-h-32",
                      ev ? `${campusTint[ev.kind] ?? campusTint.AUTRE} border-transparent` : "border-border bg-surface",
                      out && "border-dashed border-fg/20 bg-canvas text-fg-muted",
                    )}
                  >
                    <Link href={`/emploi-du-temps/jour?date=${d}`} variant="quiet" aria-label={`Ouvrir le ${formatDayLong(d)}`} className={cn("inline-flex size-8 items-center justify-center rounded-full text-base font-bold no-underline", isToday && "bg-accent text-accent-fg")}>
                      {Number(d.slice(8))}
                    </Link>
                    {ev && (ev.startYmd === d || d === b.first || d.endsWith("-01") || new Date(`${d}T12:00:00Z`).getUTCDay() === 1) ? (
                      <span className={cn("truncate rounded-md px-1.5 py-0.5 text-sm font-semibold", campusLabel[ev.kind] ?? campusLabel.AUTRE)}>{ev.title}</span>
                    ) : null}
                    {(seancesParJour.get(d) ?? []).slice(0, 3).map((x) => (
                      <Link key={x.id} href={`/emploi-du-temps?semaine=${weekStart(d)}&seance=${x.id}`} variant="quiet" aria-label={`${x.courseTitle}, ${formatTime(x.startMinute)}${x.teachers.length ? `, ${x.teachers.map((t) => t.name).join(", ")}` : ""}`} className="block truncate rounded-md border border-border bg-surface px-1.5 py-1 text-[0.9375rem] font-medium no-underline">
                        <span className="tabular-nums">{formatTime(x.startMinute)}</span> {x.courseTitle}
                      </Link>
                    ))}
                    {(seancesParJour.get(d)?.length ?? 0) > 3 ? <span className="px-1 text-sm text-fg-muted">+ {(seancesParJour.get(d)?.length ?? 0) - 3} autre{(seancesParJour.get(d)?.length ?? 0) - 3 > 1 ? "s" : ""}</span> : null}
                    {items.map((x) => (
                      <span key={x.id} title={`${x.kindLabel} : ${x.title}`} className={cn("truncate rounded-md px-1.5 py-1 text-sm font-bold text-white", solidOf(x.kind))}>
                        {x.title}
                      </span>
                    ))}
                    <NotesJour jour={d} libelle={formatDayLong(d)} notes={notesParJour.get(d) ?? []} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {usedKinds.length > 0 ? (
          <ul aria-label="Légende" className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-sm font-semibold">
            {Object.keys(kindSolid)
              .filter((k) => usedKinds.includes(k))
              .map((k) => (
                <li key={k} className="flex items-center gap-2">
                  <span aria-hidden className={cn("size-3.5 rounded-[4px]", solidOf(k))} />
                  {deadlineKindLabel[k]}
                </li>
              ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby="titre-liste" className="flex flex-col gap-4">
        <h2 id="titre-liste" className="text-lg font-semibold">
          Ce mois-ci
        </h2>
        {inMonth.length === 0 ? (
          <p className="text-fg-muted">Aucun rendu ce mois-ci.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {inMonth.map((x) => (
              <li key={x.id} className="flex gap-3 rounded-lg bg-surface p-4 border border-border">
                <span aria-hidden className={cn("mt-1 size-3 shrink-0 rounded-full", solidOf(x.kind))} />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-bold text-accent-soft-fg first-letter:uppercase">
                    {x.dayLabel}
                    {x.daysLeft >= 0 ? `, ${countdown(x.daysLeft)}` : ""}
                  </span>
                  <span className="font-bold">{x.title}</span>
                  <span className="text-sm text-fg-muted">
                    {x.kindLabel} · {x.courseCode} {x.course}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
