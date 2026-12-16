import { ChevronLeft, ChevronRight, Pin, type LucideIcon } from "lucide-react";
import { getContext } from "@/server/context";
import { loadAnnouncementsPage } from "@/server/portail";
import { EmptyState, LinkButton, Link } from "@/ui";

const PAR_PAGE = 10;

export async function ListeActualites({ searchParams, icone }: { searchParams: Promise<Record<string, string | string[] | undefined>>; icone: LucideIcon }) {
  const [ctx, p] = await Promise.all([getContext(), searchParams]);
  const brut = Array.isArray(p.page) ? p.page[0] : p.page;
  const demandee = Math.max(1, Number.parseInt(brut ?? "1", 10) || 1);
  const { rows, total } = await loadAnnouncementsPage(ctx, demandee, PAR_PAGE);
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const page = Math.min(demandee, pages);
  if (page !== demandee) return <ListeActualites searchParams={Promise.resolve({ page: String(page) })} icone={icone} />;
  if (total === 0) return <EmptyState icon={icone} title="Aucune annonce pour le moment" description="Les annonces de l’établissement apparaîtront ici dès leur publication." />;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-fg-muted" aria-live="polite">
        {total} annonce{total > 1 ? "s" : ""}, page {page} sur {pages}.
      </p>
      <ul className="flex flex-col gap-3">
        {rows.map((a) => (
          <li key={a.id} className="rounded-lg border border-border bg-surface p-5">
            <article className="flex flex-col gap-2" aria-labelledby={`annonce-${a.id}`}>
              <h2 id={`annonce-${a.id}`} className="text-lg font-semibold leading-snug">
                <Link variant="quiet" href={`/actualites/${a.id}`}>
                  {a.title}
                </Link>
              </h2>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
                {a.pinned ? (
                  <span className="inline-flex items-center gap-1 font-medium text-fg">
                    <Pin aria-hidden className="size-4" />
                    Épinglée
                  </span>
                ) : null}
                <span>{a.author}</span>
                <span>Publiée {a.dateLabel === "aujourd’hui" || a.dateLabel === "hier" ? a.dateLabel : `le ${a.dateLabel}`}</span>
              </p>
              <p>{a.excerpt}</p>
            </article>
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <nav aria-label="Pagination des actualités" className="flex items-center justify-between gap-3">
          {page > 1 ? (
            <LinkButton href={page === 2 ? "/actualites" : `/actualites?page=${page - 1}`}>
              <ChevronLeft aria-hidden />
              Annonces plus récentes
            </LinkButton>
          ) : (
            <span />
          )}
          {page < pages ? (
            <LinkButton href={`/actualites?page=${page + 1}`}>
              Annonces plus anciennes
              <ChevronRight aria-hidden />
            </LinkButton>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
