import { ArrowUpRight, CalendarDays, Megaphone, Pin } from "lucide-react";
import type { ServerContext } from "@/server/context";
import { loadAnnouncements, loadCampusAgenda, loadQuickLinks, type AnnouncementLine } from "@/server/portail";
import { Card } from "@/ui/Card";
import { Link } from "@/ui/Link";

/** Blocs « portail » de l'accueil : actualités de l'établissement, accès rapides, agenda de l'IUT. */

function Featured({ a }: { a: AnnouncementLine }) {
  return (
    <article className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-5 shadow-raise md:p-6">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-accent-soft-fg">
        {a.pinned ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5">
            <Pin aria-hidden className="size-4" />
            Épinglée
          </span>
        ) : null}
        <span>
          {a.author}, {a.dateLabel}
        </span>
      </p>
      <h3 className="text-[1.375rem] font-extrabold leading-snug text-fg md:text-2xl">
        <Link href={`/actualites/${a.id}`} variant="quiet" className="text-fg no-underline data-[hovered]:underline">
          {a.title}
        </Link>
      </h3>
      <p className="text-fg-muted">{a.excerpt}</p>
    </article>
  );
}

export async function AnnouncementsBlock({ ctx }: { ctx: ServerContext }) {
  const { rows, total } = await loadAnnouncements(ctx, 3);
  const [first, ...rest] = rows;
  return (
    <section aria-labelledby="bloc-actualites" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="bloc-actualites" className="flex items-center gap-2.5 text-2xl font-extrabold">
          <Megaphone aria-hidden className="size-6 text-accent" />
          À la une
        </h2>
        {total > 0 ? (
          <Link href="/actualites" variant="quiet" className="text-[0.9375rem] font-semibold text-accent!">
            Toutes les actualités{total > rows.length ? ` (${total})` : ""}
          </Link>
        ) : null}
      </div>
      {!first ? (
        <p className="text-fg-muted">Aucune annonce pour le moment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          <Featured a={first} />
          {rest.length > 0 ? (
            <ul className="flex flex-col">
              {rest.map((a) => (
                <li key={a.id}>
                  <Link
                    href={`/actualites/${a.id}`}
                    variant="quiet"
                    className="-mx-3 flex flex-col gap-1 rounded-[var(--radius-md)] px-3 py-3 text-fg no-underline data-[hovered]:bg-surface-hover"
                  >
                    <span className="text-sm">
                      <span className="font-semibold text-accent-soft-fg">{a.author}</span>
                      <span className="text-fg-muted">, {a.dateLabel}</span>
                    </span>
                    <span className="text-[1.0625rem] font-bold leading-snug">{a.title}</span>
                    <span className="line-clamp-1 text-fg-muted">{a.excerpt}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

export async function QuickLinksBlock({ ctx }: { ctx: ServerContext }) {
  const links = await loadQuickLinks(ctx);
  if (links.length === 0) return null;
  return (
    <Card title="Accès rapides">
      <ul className="-mx-2 grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-0.5">
        {links.map((l) => (
          <li key={l.id}>
            <a
              href={l.url}
              {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}
              className="flex min-h-11 items-center justify-between gap-2 rounded-[var(--radius-md)] px-2 py-2 font-semibold text-fg no-underline hover:bg-surface-hover"
              title={l.description ?? undefined}
            >
              <span className="min-w-0 break-words">{l.label}</span>
              {l.external ? (
                <>
                  <ArrowUpRight aria-hidden className="size-4 shrink-0 text-fg-subtle" />
                  <span className="sr-only">(nouvel onglet)</span>
                </>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export async function CampusAgendaBlock({ ctx }: { ctx: ServerContext }) {
  const events = await loadCampusAgenda(ctx, 4);
  return (
    <Card title="Agenda de l’IUT">
      {events.length === 0 ? (
        <p className="text-fg-muted">Rien de prévu prochainement.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {events.map((e) => (
            <li key={e.id} className="flex gap-3">
              <CalendarDays aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-semibold text-accent-soft-fg first-letter:uppercase">{e.ongoing ? `En cours, ${e.dateLabel}` : e.dateLabel}</span>
                <span className="font-bold">{e.title}</span>
                <span className="text-sm text-fg-muted">{e.kindLabel}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
