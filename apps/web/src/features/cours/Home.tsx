import { BookOpen, FileText, Search } from "lucide-react";
import type { ReactNode } from "react";
import { getContext } from "@/server/context";
import { getModule } from "@/modules/registry";
import { Card, Checkbox, EmptyState, Link, StatusBadge, TextField, Button } from "@/ui";
import { CreateSpaceButton } from "./CreateSpaceButton";
import { formatDate } from "./format";
import { getHome, type MyCourse, type RecentPage, type SearchHit } from "./queries";

function PageLink({ spaceId, id, children }: { spaceId: string; id: string; children: ReactNode }) {
  return (
    <Link href={`/cours/${spaceId}/${id}`} variant="quiet" className="font-medium">
      {children}
    </Link>
  );
}

function CourseRow({ c }: { c: MyCourse }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {c.spaceId ? (
          <Link href={`/cours/${c.spaceId}`} variant="quiet" className="font-medium">
            {c.code} {c.title}
          </Link>
        ) : (
          <p className="font-medium">
            {c.code} {c.title}
          </p>
        )}
        <p className="text-sm text-fg-muted">
          {c.programName}, {c.periodCode}
          {c.spaceId ? ` : ${c.publishedCount} page${c.publishedCount > 1 ? "s" : ""} publiée${c.publishedCount > 1 ? "s" : ""}` : ""}
          {c.draftCount > 0 ? `, ${c.draftCount} brouillon${c.draftCount > 1 ? "s" : ""}` : ""}
        </p>
      </div>
      {!c.spaceId ? <StatusBadge tone="neutral">Contenu à venir</StatusBadge> : null}
      {c.spaceStatus === "A_VENIR" ? <StatusBadge tone="info">Version à venir</StatusBadge> : null}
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

function RecentList({ items, empty }: { items: RecentPage[]; empty: string }) {
  if (items.length === 0) return <p className="text-fg-muted">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-border">
      {items.map((p) => (
        <li key={p.id} className="flex flex-col py-2.5">
          <PageLink spaceId={p.spaceId} id={p.id}>
            {p.title}
          </PageLink>
          <span className="text-sm text-fg-muted">
            {p.courseLabel}, modifiée le {formatDate(p.updatedAt)}
            {p.scheduledFor ? `, publication programmée le ${formatDate(p.scheduledFor)}` : ""}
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

  return (
    <div className="flex flex-col gap-6">
      {ctx.dbRole === "ADMIN" ? (
        <p>
          <Link href="/cours/import">Importer des cours depuis BookStack</Link>
        </p>
      ) : null}
      <Card title="Rechercher dans les cours">
        <form action="/cours" method="get" role="search" className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <TextField name="q" label="Mot ou expression" defaultValue={data.query} type="search" className="sm:max-w-md" />
          <Checkbox name="archives" value="1" defaultSelected={data.includeArchives}>
            Inclure les archives des années passées
          </Checkbox>
          <Button type="submit" className="sm:shrink-0">
            <Search aria-hidden />
            Rechercher
          </Button>
        </form>
        {data.hits ? (
          <div aria-live="polite" className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">
              {data.hits.length === 0 ? "Aucun résultat" : `${data.hits.length} résultat${data.hits.length > 1 ? "s" : ""}`} pour « {data.query} »
            </h3>
            {data.hits.length === 0 ? (
              <p className="text-fg-muted">
                Essayez un mot plus court ou un synonyme{!data.includeArchives ? ", ou cochez « Inclure les archives des années passées »" : ""}. Seule la version active des cours est cherchée par défaut.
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
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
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
            <Card title="Brouillons en cours">
              <RecentList items={data.drafts} empty="Aucun brouillon ni publication programmée : toutes vos pages sont publiées." />
            </Card>
          ) : null}
          <Card title="Récemment modifiés">
            {data.recent.length === 0 ? (
              <EmptyState icon={FileText} headingLevel={3} title="Rien de publié pour le moment" description="Le contenu sera publié par l’équipe pédagogique." className="py-6" />
            ) : (
              <RecentList items={data.recent} empty="" />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
