import { CalendarClock } from "lucide-react";
import { CardIcon } from "@/ui/Card";
import type { ServerContext } from "@/server/context";
import { countdown, loadUpcomingDeadlines } from "@/server/rendus";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { monthShort } from "./couleurs";

/** Bloc d'accueil : les prochains rendus, chacun avec sa date en pastille colorée et le temps restant. */
export async function ProchainsRendus({ ctx }: { ctx: ServerContext }) {
  const rows = await loadUpcomingDeadlines(ctx, 4);
  return (
    <section aria-labelledby="bloc-rendus" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CardIcon icon={CalendarClock} />
          <h2 id="bloc-rendus" className="text-[1.0625rem] font-semibold">
            Prochains rendus
          </h2>
        </div>
        <Link href="/agenda" variant="quiet" className="text-sm font-semibold text-accent!">
          Tout voir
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
              <li key={r.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2.5">
                <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-md bg-surface-muted text-fg">
                  <span className="text-base font-semibold leading-none">{Number(d)}</span>
                  <span className="text-[0.6875rem] font-medium uppercase leading-tight text-fg-muted">{monthShort[Number(m) - 1]}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="line-clamp-2 font-medium leading-snug">{r.title}</span>
                  <span className="truncate text-sm text-fg-muted">{r.kindLabel}</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-semibold", soon ? "bg-[#fde0da] text-[#8f2312]" : "bg-surface-hover text-fg-muted")}>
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
