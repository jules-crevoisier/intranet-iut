import { CalendarClock } from "lucide-react";
import type { ServerContext } from "@/server/context";
import { countdown, loadUpcomingDeadlines } from "@/server/rendus";
import { cn } from "@/ui/cn";
import { IconChip } from "@/ui/IconChip";
import { Link } from "@/ui/Link";
import { monthShort, solidOf } from "./couleurs";

/** Bloc d'accueil : les prochains rendus, chacun avec sa date en pastille colorée et le temps restant. */
export async function ProchainsRendus({ ctx }: { ctx: ServerContext }) {
  const rows = await loadUpcomingDeadlines(ctx, 4);
  return (
    <section aria-labelledby="bloc-rendus" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="bloc-rendus" className="flex items-center gap-3 text-xl font-bold">
          <IconChip icon={CalendarClock} solid="bg-[#a3218f]" />
          Prochains rendus
        </h2>
        <Link href="/agenda" variant="quiet" className="text-sm font-semibold text-accent!">
          Tout voir
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-fg-muted">Aucun rendu prévu prochainement.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => {
            const [, m, d] = r.ymd.split("-");
            const soon = r.daysLeft <= 3;
            return (
              <li key={r.id} className="flex items-center gap-3">
                <span className={cn("flex size-13 shrink-0 flex-col items-center justify-center rounded-[12px] text-white", solidOf(r.kind))}>
                  <span className="text-xl font-extrabold leading-none">{Number(d)}</span>
                  <span className="text-xs font-semibold uppercase leading-tight">{monthShort[Number(m) - 1]}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="line-clamp-2 font-bold leading-snug">{r.title}</span>
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 font-bold", soon ? "bg-[#c93d14] text-white" : "bg-surface-muted text-fg")}>{countdown(r.daysLeft)}</span>
                    <span className="truncate text-fg-muted">{r.kindLabel}</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
