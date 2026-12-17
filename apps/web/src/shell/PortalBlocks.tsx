import { PastilleCategorie } from "@/features/portail/ListeActualites";
import { ArrowUpRight, CalendarDays, Newspaper, BookUser, Briefcase, ClipboardList, GraduationCap, Library, Link2, Mail, Monitor, Pin, Utensils, type LucideIcon } from "lucide-react";
import type { ServerContext } from "@/server/context";
import { loadAnnouncements, loadCampusAgenda, loadQuickLinks, type AnnouncementLine } from "@/server/portail";
import { Card, CardIcon } from "@/ui/Card";
import { Link } from "@/ui/Link";

const linkIcons: [RegExp, LucideIcon, string][] = [
  [/messag|mail/i, Mail, "bg-[#1f72c9]"],
  [/moodle|cours|plateforme/i, GraduationCap, "bg-[#d9481f]"],
  [/biblio/i, Library, "bg-[#6a4ce8]"],
  [/inscri|dossier|apog/i, ClipboardList, "bg-[#0e8385]"],
  [/stage|altern|emploi/i, Briefcase, "bg-[#bf6200]"],
  [/informatique|support|assistance/i, Monitor, "bg-[#57536a]"],
  [/restau|crous|menu/i, Utensils, "bg-[#138a54]"],
  [/annuaire/i, BookUser, "bg-[#cf3369]"],
];
function linkIcon(label: string): [LucideIcon, string] {
  const hit = linkIcons.find(([re]) => re.test(label));
  return hit ? [hit[1], hit[2]] : [Link2, "bg-[#1f4fbf]"];
}

/** Blocs « portail » de l'accueil : actualités de l'établissement, accès rapides, agenda de l'IUT. */

function Featured({ a }: { a: AnnouncementLine }) {
  return (
    <article className="flex flex-col gap-2 rounded-md border border-border bg-surface-muted p-4">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
        <PastilleCategorie id={a.category} />
        {a.pinned ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe08a] px-2.5 py-0.5 text-[0.8125rem] font-semibold text-[#4d3800]">
            <Pin aria-hidden className="size-3.5" />
            Épinglée
          </span>
        ) : null}
        <span>
          {a.author}, {a.dateLabel}
        </span>
      </p>
      <h3 className="text-base font-semibold leading-snug text-fg">
        <Link href={`/actualites/${a.id}`} variant="quiet" className="text-fg no-underline data-[hovered]:underline">
          {a.title}
        </Link>
      </h3>
      <p className="line-clamp-2 text-[0.9375rem] text-fg-muted">{a.excerpt}</p>
    </article>
  );
}

export async function AnnouncementsBlock({ ctx }: { ctx: ServerContext }) {
  const { rows, total } = await loadAnnouncements(ctx, 3);
  const [first, ...rest] = rows;
  return (
    <section aria-labelledby="bloc-actualites" className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CardIcon icon={Newspaper} />
          <h2 id="bloc-actualites" className="text-[1.0625rem] font-normal">
            À la une
          </h2>
        </div>
        {total > 0 ? (
          <Link href="/actualites" variant="quiet" className="text-sm font-semibold text-accent!">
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
                    className="-mx-3 flex flex-col gap-0.5 rounded-[var(--radius-md)] px-3 py-2 text-fg no-underline data-[hovered]:bg-surface-hover"
                  >
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <PastilleCategorie id={a.category} />
                      <span className="text-fg-muted">
                        {a.author}, {a.dateLabel}
                      </span>
                    </span>
                    <span className="font-medium leading-snug">{a.title}</span>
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
    <Card title="Accès rapides" icon={<CardIcon icon={Link2} />}>
      <ul className="-mx-2 grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-0.5">
        {links.map((l) => (
          <li key={l.id}>
            <a
              href={l.url}
              {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}
              className="flex min-h-11 items-center justify-between gap-2 rounded-md px-2 py-1.5 font-medium text-fg no-underline hover:bg-surface-hover"
              title={l.description ?? undefined}
            >
              <span className="flex min-w-0 items-center gap-3">
                {(() => {
                  const [I] = linkIcon(l.label);
                  return <CardIcon icon={I} className="size-8" />;
                })()}
                <span className="min-w-0 break-words">{l.label}</span>
              </span>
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
    <Card title="Agenda de l’IUT" icon={<CardIcon icon={CalendarDays} />}>
      {events.length === 0 ? (
        <p className="text-fg-muted">Rien de prévu prochainement.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {events.map((e) => (
            <li key={e.id} className="flex">
              
              <div className="flex min-w-0 flex-col">
                <span className="text-sm text-fg-muted first-letter:uppercase">{e.ongoing ? `En cours, ${e.dateLabel}` : e.dateLabel}</span>
                <span className="font-medium">{e.title}</span>
                <span className="text-sm text-fg-muted">{e.kindLabel}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
