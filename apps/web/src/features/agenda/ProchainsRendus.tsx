import { CalendarClock } from "lucide-react";
import type { ServerContext } from "@/server/context";
import { countdown, loadUpcomingDeadlines } from "@/server/rendus";
import { cn } from "@/ui/cn";
import { IconChip } from "@/ui/IconChip";
import { Link } from "@/ui/Link";
import { monthShort, solidOf } from "./couleurs";

/** Bloc d'accueil : les prochains rendus, chacun avec sa date en pastille colorée et le temps restant. */
export async function ProchainsRendus({ ctx }: { ctx: ServerContext }) {
  const rows = await loadUpcomingDeadlines(ctx, 5);
  return (
    <section aria-labelledby="bloc-rendus" className="flex flex-col gap-4 rounded-lg bg-surface p-5 shadow-raise md:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="bloc-rendus" className="flex items-center gap-3 text-xl font-bold">
          <IconChip icon={CalendarClock} solid="bg-[#a3218f]" />
          Prochains rendus
        </h2>
        <Link href="/agenda" variant="quiet" className="text-sm font-semibold text-accent!">
          Ouvrir l’agenda
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-fg-muted">Aucun rendu prévu prochainement.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const [, m, d] = r.ymd.split("-");
            const soon = r.daysLeft <= 3;
            return (
              <li key={r.id} className="flex items-center gap-4 rounded-[var(--radius-md)] py-1.5">
                <span className={cn("flex size-14 shrink-0 flex-col items-center justify-center rounded-[12px] text-white", solidOf(r.kind))}>
                  <span className="text-xl font-extrabold leading-none">{Number(d)}</span>
                  <span className="text-xs font-semibold uppercase leading-tight">{monthShort[Number(m) - 1]}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-bold leading-snug">{r.title}</span>
                  <span className="truncate text-sm text-fg-muted">
                    {r.kindLabel} · {r.courseCode} {r.course}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-sm font-bold",
                    soon ? "bg-[#c93d14] text-white" : "bg-surface-muted text-fg",
                  )}
                >
                  {countdown(r.daysLeft)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
