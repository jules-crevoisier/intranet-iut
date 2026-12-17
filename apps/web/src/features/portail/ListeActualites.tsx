import { ChevronLeft, ChevronRight, Pin, type LucideIcon } from "lucide-react";
import { getContext } from "@/server/context";
import { loadAnnouncementsPage } from "@/server/portail";
import { EmptyState, LinkButton, Link, cn } from "@/ui";
import { BoutonInteret, MotCle } from "./BoutonsActualite";
import { CATEGORIES, categorieDe, estCategorie } from "./categories";

const PAR_PAGE = 10;

type Params = Record<string, string | string[] | undefined>;
const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Adresse de la liste avec un jeu de filtres. */
function lien(f: { categorie?: string; tag?: string; suivis?: boolean; page?: number }) {
  const q = new URLSearchParams();
  if (f.categorie) q.set("categorie", f.categorie);
  if (f.tag) q.set("tag", f.tag);
  if (f.suivis) q.set("suivis", "1");
  if (f.page && f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `/actualites?${s}` : "/actualites";
}

/** Pastille de catégorie : couleur de la catégorie, libellé toujours écrit, sans ombre ni dégradé. */
export function PastilleCategorie({ id }: { id: string }) {
  const c = categorieDe(id);
  return <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-sm font-semibold", c.classe)}>{c.label}</span>;
}

export async function ListeActualites({ searchParams, icone }: { searchParams: Promise<Params>; icone: LucideIcon }) {
  const [ctx, p] = await Promise.all([getContext(), searchParams]);
  const demandee = Math.max(1, Number.parseInt(un(p.page) ?? "1", 10) || 1);
  const categorieBrute = un(p.categorie) ?? "";
  const categorie = estCategorie(categorieBrute) ? categorieBrute : undefined;
  const tag = (un(p.tag) ?? "").toLowerCase().slice(0, 24) || undefined;
  const suivisSeuls = un(p.suivis) === "1";
  const { rows, total, suivis } = await loadAnnouncementsPage(ctx, demandee, PAR_PAGE, { categorie, tag, suivis: suivisSeuls });
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const page = Math.min(demandee, pages);
  const filtre = { categorie, tag, suivis: suivisSeuls };
  if (page !== demandee) return <ListeActualites searchParams={Promise.resolve({ ...p, page: String(page) })} icone={icone} />;
  const filtrees = !!(categorie || tag || suivisSeuls);

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Filtrer les annonces" className="flex flex-col gap-3">
        <ul className="flex flex-wrap gap-2">
          {[{ id: "", label: "Toutes" }, ...CATEGORIES].map((c) => {
            const actif = (categorie ?? "") === c.id && !tag && !suivisSeuls;
            return (
              <li key={c.id || "toutes"}>
                <Link
                  href={lien({ categorie: c.id || undefined })}
                  variant="quiet"
                  aria-current={actif ? "page" : undefined}
                  className={cn("inline-flex min-h-9 items-center rounded-md border px-3 text-sm font-semibold no-underline", actif ? "border-accent bg-accent-soft text-accent-soft-fg underline decoration-2 underline-offset-4" : "border-border bg-surface text-fg hover:bg-surface-hover")}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
          <li>
            <Link
              href={lien({ suivis: true })}
              variant="quiet"
              aria-current={suivisSeuls ? "page" : undefined}
              className={cn("inline-flex min-h-9 items-center rounded-md border px-3 text-sm font-semibold no-underline", suivisSeuls ? "border-accent bg-accent-soft text-accent-soft-fg underline decoration-2 underline-offset-4" : "border-border bg-surface text-fg hover:bg-surface-hover")}
            >
              Mes sujets{suivis.length ? ` (${suivis.length})` : ""}
            </Link>
          </li>
        </ul>
        {suivisSeuls && suivis.length === 0 ? <p className="text-fg-muted">Vous ne suivez encore aucun mot-clé : touchez « Suivre » à côté d’un mot-clé pour retrouver ici les annonces qui le portent.</p> : null}
        {tag ? (
          <p className="text-fg-muted">
            Annonces portant le mot-clé « {tag} ». <Link href={lien({})}>Voir toutes les annonces</Link>
          </p>
        ) : null}
      </nav>

      {total === 0 ? (
        filtrees ? (
          <EmptyState icon={icone} title="Aucune annonce ne correspond" description="Changez de catégorie ou revenez à toutes les annonces." action={<LinkButton href="/actualites">Toutes les annonces</LinkButton>} />
        ) : (
          <EmptyState icon={icone} title="Aucune annonce pour le moment" description="Les annonces de l’établissement apparaîtront ici dès leur publication." />
        )
      ) : (
        <>
          <p className="text-fg-muted" aria-live="polite">
            {total} annonce{total > 1 ? "s" : ""}, page {page} sur {pages}.
          </p>
          <ul className="flex flex-col gap-3">
            {rows.map((a) => (
              <li key={a.id} className="rounded-lg border border-border bg-surface p-5">
                <article className="flex flex-col gap-3" aria-labelledby={`annonce-${a.id}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-fg-muted">
                    <PastilleCategorie id={a.category} />
                    {a.pinned ? (
                      <span className="inline-flex items-center gap-1 font-medium text-fg">
                        <Pin aria-hidden className="size-4" />
                        Épinglée
                      </span>
                    ) : null}
                    <span>{a.author}</span>
                    <span>Publiée {a.dateLabel === "aujourd’hui" || a.dateLabel === "hier" ? a.dateLabel : `le ${a.dateLabel}`}</span>
                  </div>
                  <h2 id={`annonce-${a.id}`} className="text-lg font-semibold leading-snug">
                    <Link variant="quiet" href={`/actualites/${a.id}`}>
                      {a.title}
                    </Link>
                  </h2>
                  <p>{a.excerpt}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <BoutonInteret id={a.id} actif={a.interestedByMe} nombre={a.interested} />
                    {a.tags.map((t) => (
                      <MotCle key={t} tag={t} suivi={suivis.includes(t)} href={lien({ tag: t })} />
                    ))}
                  </div>
                </article>
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <nav aria-label="Pagination des actualités" className="flex items-center justify-between gap-3">
              {page > 1 ? (
                <LinkButton href={lien({ ...filtre, page: page - 1 })}>
                  <ChevronLeft aria-hidden />
                  Annonces plus récentes
                </LinkButton>
              ) : (
                <span />
              )}
              {page < pages ? (
                <LinkButton href={lien({ ...filtre, page: page + 1 })}>
                  Annonces plus anciennes
                  <ChevronRight aria-hidden />
                </LinkButton>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
