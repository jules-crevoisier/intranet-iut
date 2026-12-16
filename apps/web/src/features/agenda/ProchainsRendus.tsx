import { CircleCheck } from "lucide-react";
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
    <section aria-labelledby="bloc-rendus" className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CardIcon icon={CircleCheck} />
          <h2 id="bloc-rendus" className="text-[1.0625rem] font-normal">
            Prochains rendus
          </h2>
        </div>
        <Link href="/emploi-du-temps/agenda" variant="quiet" className="text-sm font-semibold text-accent!">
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
              <li key={r.id} className="flex items-center justify-between gap-4 rounded-md border border-border px-5 py-4">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 font-medium leading-snug">{r.title}</span>
                  <span className="truncate text-[0.8125rem] text-fg-muted">
                    {r.kindLabel}, à rendre le {Number(d)} {monthShort[Number(m) - 1]}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[0.8125rem]", soon ? "font-medium text-danger-fg" : "text-fg")}>{countdown(r.daysLeft)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
