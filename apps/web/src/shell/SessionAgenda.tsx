import { BookOpen, ClipboardCheck, MapPin, Users } from "lucide-react";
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

function KindChip({ s, className }: { s: SessionLine; className?: string }) {
  return (
    <span className={cn("inline-flex h-7 min-w-11 shrink-0 items-center justify-center rounded-full px-2.5 text-sm font-semibold", tintOf(s.kind), className)}>
      {s.kindLabel}
    </span>
  );
}

/** Prochaine séance mise en avant : l'horaire en grand, puis ce qu'il faut savoir pour y aller. */
function NextSession({ s, links }: { s: SessionLine; links: SessionLinks }) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-[var(--radius-md)] p-4", tintOf(s.kind))}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">
          {s.isToday ? "Prochaine séance, aujourd’hui" : `Prochaine séance, ${s.day}`}
        </p>
        {s.note ? <StatusBadge tone={s.note.tone}>{s.note.label}</StatusBadge> : null}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-[1.75rem] font-bold leading-none tracking-tight tabular-nums">{s.range}</p>
        <h3 className="text-lg font-extrabold leading-snug text-fg">{s.title}</h3>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-fg">
        <li className="flex items-center gap-2">
          <span className="font-semibold">{s.kindLabel}</span>
        </li>
        <li className="flex items-center gap-2">
          <MapPin aria-hidden className="size-4 opacity-80" />
          {s.room ?? "Salle à préciser"}
        </li>
        {s.groups ? (
          <li className="flex items-center gap-2">
            <Users aria-hidden className="size-4 opacity-80" />
            Groupe {s.groups}
          </li>
        ) : null}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Link
          href={links.session(s.id)}
          variant="quiet"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-bg px-4 font-semibold text-fg no-underline border border-border data-[hovered]:bg-surface-hover"
        >
          <BookOpen aria-hidden className="size-4" />
          Ouvrir le cours du jour
        </Link>
        {links.call ? (
          <Link
            href={links.call(s.id)}
            variant="quiet"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-bg px-4 font-semibold text-fg no-underline border border-border data-[hovered]:bg-surface-hover"
          >
            <ClipboardCheck aria-hidden className="size-4" />
            Faire l’appel
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/** Séances suivantes regroupées par jour. */
function Upcoming({ rows, links }: { rows: SessionLine[]; links: SessionLinks }) {
  const days: { day: string; items: SessionLine[] }[] = [];
  for (const s of rows) {
    const last = days.at(-1);
    if (last && last.day === s.day) last.items.push(s);
    else days.push({ day: s.day, items: [s] });
  }
  return (
    <div className="flex flex-col gap-3">
      {days.slice(0, 2).map((d) => (
        <section key={d.day} aria-label={d.day} className="flex flex-col gap-1.5">
          <h3 className="font-bold first-letter:uppercase">{d.day}</h3>
          <ul className="flex flex-col">
            {d.items.map((s) => (
              <li key={s.id}>
                <Link
                  href={links.session(s.id)}
                  variant="quiet"
                  className="-mx-3 grid min-h-11 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 rounded-[var(--radius-md)] px-3 py-1.5 text-fg no-underline data-[hovered]:bg-surface-hover"
                >
                  <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">{s.range}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex min-w-0 items-center gap-2">
                      <KindChip s={s} className="h-6 min-w-0 px-2 text-xs" />
                      <span className="truncate font-bold">{s.title}</span>
                    </span>
                    <span className="truncate text-sm text-fg-muted">
                      {[s.room ?? "Salle à préciser", s.groups ? `groupe ${s.groups}` : null].filter(Boolean).join(" · ")}
                      {s.note ? ` · ${s.note.label}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function SessionAgenda({ rows, total, links }: { rows: SessionLine[]; total: number; links: SessionLinks }) {
  const [first, ...rest] = rows;
  if (!first) return null;
  return (
    <div className="flex flex-col gap-4">
      <NextSession s={first} links={links} />
      {rest.length > 0 ? <Upcoming rows={rest} links={links} /> : null}
      {total > rows.length ? (
        <Link href="/emploi-du-temps" className="self-start font-medium">
          Voir toute ma semaine ({total} séances à venir)
        </Link>
      ) : null}
    </div>
  );
}
