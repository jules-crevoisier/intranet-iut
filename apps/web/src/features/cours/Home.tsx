import { BookOpen, ChevronRight, FileText, Search, Upload } from "lucide-react";
import { cn } from "@/ui/cn";
import type { ReactNode } from "react";
import { getContext } from "@/server/context";
import { getModule } from "@/modules/registry";
import { Card, Checkbox, EmptyState, Link, LinkButton, PageHeader, StatusBadge, TextField, Button } from "@/ui";
import { CreateSpaceButton } from "./CreateSpaceButton";
import { CreerCours } from "./CreerCours";
import { formatDate } from "./format";
import { getHome, type MyCourse, type RecentPage, type SearchHit } from "./queries";

function PageLink({ spaceId, id, children }: { spaceId: string; id: string; children: ReactNode }) {
  return (
    <Link href={`/cours/${spaceId}/${id}`} variant="quiet" className="font-medium">
      {children}
    </Link>
  );
}

const PALETTE = ["bg-tint-violet text-tint-violet-fg", "bg-tint-sky text-tint-sky-fg", "bg-tint-mint text-tint-mint-fg", "bg-tint-coral text-tint-coral-fg", "bg-tint-rose text-tint-rose-fg", "bg-tint-teal text-tint-teal-fg", "bg-tint-sand text-tint-sand-fg"];
/** Couleur stable par matière (dérivée du code), comme les vignettes de cours d'une plateforme pédagogique. */
const courseColor = (code: string) => PALETTE[[...code].reduce((n, ch) => n + ch.charCodeAt(0), 0) % PALETTE.length]!;

function CourseRow({ c }: { c: MyCourse }) {
  const inner = (
    <>
      <span aria-hidden className={cn("flex h-11 w-16 shrink-0 items-center justify-center rounded-md text-sm font-semibold", c.spaceId ? courseColor(c.code) : "bg-surface-hover text-fg-muted")}>
        {c.code}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium leading-snug">
          <span className="sr-only">{c.code} </span>
          {c.title}
        </span>
        <span className="text-sm text-fg-muted">
          {c.spaceId ? `${c.publishedCount} page${c.publishedCount > 1 ? "s" : ""} publiée${c.publishedCount > 1 ? "s" : ""}` : "Contenu à venir"}
          {c.draftCount > 0 ? `, ${c.draftCount} brouillon${c.draftCount > 1 ? "s" : ""}` : ""}
          {` · ${c.programName}, ${c.periodCode}`}
        </span>
      </span>
      {c.spaceStatus === "A_VENIR" ? <StatusBadge tone="info">Version à venir</StatusBadge> : null}
      {c.spaceId ? <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-subtle" /> : null}
    </>
  );
  return (
    <li>
      {c.spaceId ? (
        <Link href={`/cours/${c.spaceId}`} variant="quiet" className="-mx-3 flex min-h-16 items-center gap-4 rounded-[var(--radius-md)] px-3 py-2 text-fg no-underline data-[hovered]:bg-surface-hover">
          {inner}
        </Link>
      ) : (
        <div className="-mx-3 flex min-h-16 items-center gap-4 px-3 py-2 text-fg-muted">{inner}</div>
      )}
    </li>
  );
}

function HitItem({ h }: { h: SearchHit }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <p>
        <PageLink spaceId={h.spaceId} id={h.id}>
          {h.title}
        </PageLink>
        {!h.published ? (
          <>
            {" "}
            <StatusBadge tone="neutral">Brouillon</StatusBadge>
          </>
        ) : h.scheduledFor ? (
          <>
            {" "}
            <StatusBadge tone="info">Programmée pour le {formatDate(h.scheduledFor)}</StatusBadge>
          </>
        ) : null}
      </p>
      <p className="text-sm text-fg-muted">
        {h.courseLabel}, année {h.yearLabel}
      </p>
      {h.snippet ? (
        <p className="text-[0.95rem] text-fg-muted">
          {h.snippet.before}
          <strong className="font-bold text-fg">{h.snippet.match}</strong>
          {h.snippet.after}
        </p>
      ) : null}
    </li>
  );
}

function RecentList({ items, empty, brouillons = false }: { items: RecentPage[]; empty: string; brouillons?: boolean }) {
  if (items.length === 0) return <p className="text-fg-muted">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-border">
      {items.map((p) => (
        <li key={p.id} className="flex flex-col gap-0.5 py-2.5">
          <span className="flex flex-wrap items-center gap-2">
            <PageLink spaceId={p.spaceId} id={p.id}>
              {p.title}
            </PageLink>
            {brouillons ? (
              p.scheduledFor ? (
                <StatusBadge tone="info">Programmée le {formatDate(p.scheduledFor)}</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Brouillon</StatusBadge>
              )
            ) : null}
          </span>
          <span className="text-sm text-fg-muted">
            {brouillons ? "Page du cours " : ""}
            {p.courseLabel}, modifiée le {formatDate(p.updatedAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export async function Home({ searchParams }: { searchParams: Promise<{ q?: string | string[]; archives?: string | string[] }> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const archives = sp.archives === "1";
  const ctx = await getContext();
  if (!getModule("cours").roles.includes(ctx.role)) {
    return <EmptyState icon={BookOpen} title="Ce module n’est pas disponible pour votre rôle" description="Changez de rôle de démonstration ou retournez à votre journée." />;
  }
  const data = await getHome(ctx, q, archives);

  const actions =
    data.isTeacher || ctx.dbRole === "ADMIN" ? (
      <div className="flex flex-wrap items-center gap-2">
        {ctx.dbRole === "ADMIN" ? (
          <LinkButton variant="ghost" href="/cours/import">
            <Upload aria-hidden /> Importer depuis BookStack
          </LinkButton>
        ) : null}
        {data.isTeacher ? <CreerCours matieres={data.withoutSpace.map((c) => ({ courseId: c.courseId, label: `${c.code} ${c.title}` }))} /> : null}
      </div>
    ) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Cours" actions={actions} />
      <section aria-label="Rechercher dans les cours" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <form action="/cours" method="get" role="search" aria-label="Rechercher dans les cours" className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:max-w-xl sm:flex-1">
              <TextField name="q" label="Rechercher dans tous les cours" defaultValue={data.query} type="search" />
            </div>
            <Button type="submit" className="sm:shrink-0">
              <Search aria-hidden />
              Rechercher
            </Button>
          </div>
          {/* Les archives ne servent qu'une fois une recherche lancée : l'option n'apparaît qu'à ce moment. */}
          {data.query ? (
            <Checkbox name="archives" value="1" defaultSelected={data.includeArchives}>
              Chercher aussi dans les archives des années passées
            </Checkbox>
          ) : null}
        </form>
        {data.hits ? (
          <div aria-live="polite" className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">
              {data.hits.length === 0 ? "Aucun résultat" : `${data.hits.length} résultat${data.hits.length > 1 ? "s" : ""}`} pour « {data.query} »
            </h3>
            {data.hits.length === 0 ? (
              <p className="text-fg-muted">
                Essayez un mot plus court ou un synonyme{!data.includeArchives ? ", ou cochez « Chercher aussi dans les archives des années passées »" : ""}. Seule la version active des cours est cherchée par défaut.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.hits.map((h) => (
                  <HitItem key={h.id} h={h} />
                ))}
              </ul>
            )}
          </div>
        ) : data.query.length > 0 ? (
          <p className="text-fg-muted">Saisissez au moins 2 caractères.</p>
        ) : null}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title={data.periodCode ? `Mes cours du semestre ${data.periodCode}` : "Mes cours du semestre"}>
          {data.courses.length === 0 && data.withoutSpace.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              headingLevel={3}
              title={data.role === "etudiant" ? "Vous n’êtes inscrit à aucune matière" : "Aucun cours à afficher"}
              description={data.role === "etudiant" ? "Contactez votre secrétariat." : "Les enseignements de votre semestre apparaîtront ici dès leur ouverture."}
            />
          ) : (
            <>
              {data.yearLabel ? <p className="text-sm text-fg-muted">Année universitaire {data.yearLabel}</p> : null}
              <ul className="flex flex-col divide-y divide-border">
                {data.courses.map((c) => (
                  <CourseRow key={c.courseId} c={c} />
                ))}
              </ul>
              {data.withoutSpace.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h3 className="text-base font-semibold">Matières sans espace de cours</h3>
                  <ul className="flex flex-col divide-y divide-border">
                    {data.withoutSpace.map((c) => (
                      <li key={c.courseId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="font-medium">
                          {c.code} {c.title}
                        </p>
                        <CreateSpaceButton courseId={c.courseId} label={`${c.code} ${c.title}`} />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          {data.isTeacher ? (
            <Card title="Mes pages pas encore publiées">
              <RecentList brouillons items={data.drafts} empty="Toutes vos pages sont publiées." />
            </Card>
          ) : null}
          <Card title="Dernières pages publiées">
            {data.recent.length === 0 ? (
              <EmptyState icon={FileText} headingLevel={3} title="Rien de publié pour le moment" description="Le contenu sera publié par l’équipe pédagogique." className="py-6" />
            ) : (
              <RecentList items={data.recent.slice(0, 5)} empty="" />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
