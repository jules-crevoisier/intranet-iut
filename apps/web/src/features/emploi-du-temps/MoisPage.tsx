import { ChevronLeft, ChevronRight } from "lucide-react";
import { Suspense } from "react";
import { getContext } from "@/server/context";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { Skeleton } from "@/ui";
import { monthLong } from "@/features/agenda/couleurs";
import { addDays, formatTime, parisParts, weekdayOf, weekStart } from "./dates";
import { loadWeek } from "./queries";
import { sessionAccessibleName, type SessionView } from "./types";

const BASE = "/emploi-du-temps/mois";
const jours = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
type Params = Record<string, string | string[] | undefined>;

function bornes(param: string | undefined, today: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  const year = m ? Number(m[1]) : Number(today.slice(0, 4));
  const month = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? Number(m[2]) : Number(today.slice(5, 7));
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const suivant = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return {
    year,
    month,
    first,
    last: addDays(suivant, -1),
    prev: month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`,
    next: month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`,
  };
}

export function MoisPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[34rem] w-full" />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

/** Vue du mois : les séances de chaque jour, un clic ouvre la semaine ou la liste du jour. */
async function Contenu({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const today = parisParts(new Date()).ymd;
  const b = bornes(typeof sp.mois === "string" ? sp.mois : undefined, today);
  const debut = weekStart(b.first);
  const fin = addDays(b.last, 7 - weekdayOf(b.last));
  const lundis: string[] = [];
  for (let d = debut; d <= fin; d = addDays(d, 7)) lundis.push(d);
  const semaines = await Promise.all(lundis.map((monday) => loadWeek(ctx, { monday, filters: {}, all: false })));
  const parJour = new Map<string, SessionView[]>();
  for (const s of semaines.flatMap((w) => w.sessions)) if (!s.cancelled) parJour.set(s.ymd, [...(parJour.get(s.ymd) ?? []), s]);
  for (const l of parJour.values()) l.sort((a, c) => a.startMinute - c.startMinute);
  const total = [...parJour.entries()].filter(([d]) => d >= b.first && d <= b.last).reduce((n, [, l]) => n + l.length, 0);
  const jours42: string[] = [];
  for (let d = debut; d <= fin; d = addDays(d, 1)) jours42.push(d);

  return (
    <section aria-labelledby="titre-mois" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="titre-mois" className="text-2xl font-bold first-letter:uppercase" aria-live="polite">
          {monthLong[b.month - 1]} {b.year}
        </h2>
        <div className="flex items-center gap-1">
          <Link href={`${BASE}?mois=${b.prev}`} variant="quiet" aria-label="Mois précédent" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <Link href={BASE} variant="quiet" className="px-3 font-medium">
            Aujourd’hui
          </Link>
          <Link href={`${BASE}?mois=${b.next}`} variant="quiet" aria-label="Mois suivant" className="inline-flex size-11 items-center justify-center rounded-full data-[hovered]:bg-surface-hover">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </div>
      </div>
      <p className="text-fg-muted">
        {total} séance{total > 1 ? "s" : ""} ce mois-ci. Touchez un jour pour voir sa liste détaillée.
      </p>
      <div role="grid" aria-label={`Séances de ${monthLong[b.month - 1]} ${b.year}`} className="grid grid-cols-7 gap-1.5">
        {jours.map((j) => (
          <div key={j} role="columnheader" className="px-1 pb-1 text-base font-semibold text-fg-muted">
            {j}
          </div>
        ))}
        {jours42.map((d) => {
          const hors = d < b.first || d > b.last;
          const liste = parJour.get(d) ?? [];
          const aujourdhui = d === today;
          return (
            <div key={d} role="gridcell" className={cn("flex min-h-28 flex-col gap-1 rounded-md border p-1.5 md:min-h-32", hors ? "border-dashed border-fg/20 bg-canvas text-fg-muted" : "border-fg/25 bg-surface-muted")}>
              <Link href={`/emploi-du-temps?semaine=${weekStart(d)}&vue=liste`} variant="quiet" aria-label={`${Number(d.slice(8))} ${monthLong[Number(d.slice(5, 7)) - 1]}${aujourdhui ? ", aujourd’hui" : ""}, ${liste.length} séance${liste.length > 1 ? "s" : ""}`} className={cn("inline-flex size-8 items-center justify-center rounded-full text-base font-semibold no-underline", aujourdhui && "bg-accent text-accent-fg")}>
                {Number(d.slice(8))}
              </Link>
              <ul className="flex flex-col gap-1">
                {liste.slice(0, 3).map((s) => (
                  <li key={s.id}>
                    <Link href={`/emploi-du-temps?semaine=${weekStart(d)}&seance=${s.id}`} variant="quiet" aria-label={sessionAccessibleName(s)} className="block truncate rounded bg-surface px-1.5 py-0.5 text-sm no-underline">
                      <span className="tabular-nums">{formatTime(s.startMinute)}</span> {s.courseCode}
                    </Link>
                  </li>
                ))}
                {liste.length > 3 ? <li className="px-1 text-sm text-fg-muted">+ {liste.length - 3} autre{liste.length - 3 > 1 ? "s" : ""}</li> : null}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
