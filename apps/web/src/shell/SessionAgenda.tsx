import { ClipboardCheck } from "lucide-react";
import type { SessionLine } from "@/server/dashboard";
import { cn } from "@/ui/cn";
import { Link } from "@/ui/Link";
import { StatusBadge } from "@/ui/StatusBadge";
import type { SessionLinks } from "./DashboardBlocks";

/** Teinte par type de séance : le type est toujours écrit en toutes lettres, la teinte n'est qu'un repère. */
const tint: Record<string, string> = {
  CM: "bg-tint-violet text-tint-violet-fg",
  TD: "bg-tint-sky text-tint-sky-fg",
  TP: "bg-tint-mint text-tint-mint-fg",
  SAE: "bg-tint-sand text-tint-sand-fg",
  PTUT: "bg-tint-sand text-tint-sand-fg",
  EVALUATION: "bg-tint-rose text-tint-rose-fg",
};
const tintOf = (kind: string) => tint[kind] ?? "bg-surface-muted text-fg-muted";
/** Filet vertical de l'agenda, teinté discrètement par type. */
const line: Record<string, string> = { CM: "border-[#ddd5fb]", TD: "border-[#cfe3f8]", TP: "border-[#cdebd9]", SAE: "border-[#fcf2b7]", PTUT: "border-[#fcf2b7]", EVALUATION: "border-[#f9d3dc]" };
const lineOf = (kind: string) => line[kind] ?? "border-[#ebeae5]";

function KindChip({ s, className }: { s: SessionLine; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center justify-center rounded px-1.5 text-[0.6875rem] font-semibold", tintOf(s.kind), className)}>
      {s.kindLabel}
    </span>
  );
}

/** Séances regroupées par jour, présentées comme un agenda : horaire, filet, type et salle, intitulé. */
function Events({ rows, links }: { rows: SessionLine[]; links: SessionLinks }) {
  const days: { day: string; items: SessionLine[] }[] = [];
  for (const s of rows) {
    const last = days.at(-1);
    if (last && last.day === s.day) last.items.push(s);
    else days.push({ day: s.day, items: [s] });
  }
  return (
    <div className="flex flex-col gap-4">
      {days.slice(0, 3).map((d) => (
        <section key={d.day} aria-label={d.day} className="flex flex-col">
          <h3 className="pb-1 text-sm text-fg-muted first-letter:uppercase">{d.day}</h3>
          <ul className="flex flex-col divide-y divide-border">
            {d.items.map((s) => {
              const [start, end] = s.range.split(" à ");
              return (
                <li key={s.id}>
                  <Link
                    href={links.session(s.id)}
                    variant="quiet"
                    className="-mx-2 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-4 rounded-md px-2 py-3 text-fg no-underline! data-[hovered]:bg-surface-muted"
                  >
                    <span className="flex flex-col gap-1.5 tabular-nums">
                      <span className="font-medium">{start}</span>
                      {end ? <span className="text-[0.8125rem] text-fg-muted">{end}</span> : null}
                    </span>
                    <span className={cn("flex min-w-0 flex-col gap-1.5 border-l-[3px] pl-4", lineOf(s.kind))}>
                      <span className="flex min-w-0 items-center gap-2 text-[0.8125rem] text-fg-muted">
                        <KindChip s={s} />
                        <span className="truncate">
                          {[s.room ?? "Salle à préciser", s.groups ? `groupe ${s.groups}` : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="truncate">{s.title}</span>
                      {s.note ? <StatusBadge tone={s.note.tone}>{s.note.label}</StatusBadge> : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function SessionAgenda({ rows, total, links }: { rows: SessionLine[]; total: number; links: SessionLinks }) {
  const first = rows[0];
  if (!first) return null;
  return (
    <div className="flex flex-col gap-4">
      <Events rows={rows} links={links} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
        <Link href="/emploi-du-temps" className="font-medium text-accent! no-underline! data-[hovered]:underline!">
          Voir toute ma semaine{total > rows.length ? ` (${total} séances)` : ""}
        </Link>
        {links.call ? (
          <Link href={links.call(first.id)} className="inline-flex items-center gap-1.5 font-medium text-accent! no-underline! data-[hovered]:underline!">
            <ClipboardCheck aria-hidden className="size-4" />
            Faire l’appel de la prochaine séance
          </Link>
        ) : null}
      </div>
    </div>
  );
}
