import { ArrowLeft, ArrowRight, Paperclip, PencilLine } from "lucide-react";
import type { ReactNode } from "react";
import { getContext } from "@/server/context";
import { seesDrafts, visibilityLabels } from "./access";
import { Link, LinkButton, PageHeader, StatusBadge } from "@/ui";
import { Denied, Missing } from "./Denied";
import { ExporterPdf } from "./ExporterPdf";
import { JoindreFichier } from "./JoindreFichier";
import { formatDate, formatDateTime, formatSize, sessionKindLabels } from "./format";
import { MarkdownView } from "./MarkdownView";
import { extractToc, parseMarkdown, readingMinutes } from "./markdown";
import { getPage, type PageDetail, type SpaceView } from "./queries";
import { Sommaire } from "./Sommaire";
import { ancestors, buildTree, neighbours } from "./tree";

/** Corps d'une page : métadonnées, texte, fichiers. Partagé avec l'écran « Cours du jour ». */
export function PageBody({ page, sessionId, isTeam }: { page: PageDetail; sessionId?: string; isTeam: boolean }): ReactNode {
  const toc = extractToc(parseMarkdown(page.contentMd)).filter((t) => t.level <= 3);
  const minutes = readingMinutes(page.contentMd);
  return (
    <article className="flex min-w-0 flex-col gap-6">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
        <span>
          Modifiée le {formatDate(page.updatedAt)}
          {page.authorName ? ` par ${page.authorName}` : ""}
        </span>
        <span>Lecture : environ {minutes} min</span>
        {isTeam ? <span>Version {page.version}</span> : null}
        {isTeam && !page.published ? <StatusBadge tone="warning">Brouillon, invisible des étudiants</StatusBadge> : null}
        {isTeam && page.published && !page.live && page.publishAt ? (
          <StatusBadge tone="info">Programmée pour le {formatDateTime(page.publishAt)}, invisible des étudiants d’ici là</StatusBadge>
        ) : null}
        {isTeam ? <span>Visible par : {visibilityLabels[page.visibility]}</span> : null}
      </p>

      {toc.length > 2 ? (
        <nav aria-label="Sur cette page" className="max-w-[68ch] rounded-lg bg-tint-violet p-4 text-tint-violet-fg">
          <p className="mb-2 font-bold text-fg">Sur cette page</p>
          <ol className="flex flex-col gap-1">
            {toc.map((t) => (
              <li key={t.id} style={{ paddingLeft: `${(t.level - 1) * 1}rem` }}>
                <a href={`#${t.id}`} className="rounded-sm font-semibold text-tint-violet-fg underline underline-offset-[3px] decoration-1 hover:decoration-2">
                  {t.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      {page.contentMd.trim() ? <MarkdownView source={page.contentMd} sessionId={sessionId} /> : <p className="text-fg-muted">Cette page ne contient pas encore de texte.</p>}

      {isTeam && page.sessions.length > 0 ? (
        <section aria-labelledby="seances-liees" className="max-w-[68ch]">
          <h2 id="seances-liees" className="mb-2 text-lg font-semibold">
            Séances qui utilisent cette page
          </h2>
          <ul className="flex flex-col gap-1.5">
            {page.sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/cours/seance/${s.id}`}>
                  {sessionKindLabels[s.kind] ?? "Séance"} du {formatDateTime(s.startsAt)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {page.attachments.length > 0 ? (
        <section aria-labelledby="pj" className="max-w-[68ch]">
          <h2 id="pj" className="mb-2 text-lg font-semibold">
            Fichiers joints
          </h2>
          <ul className="flex flex-col gap-1.5">
            {page.attachments.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <Paperclip aria-hidden className="size-4 shrink-0 text-fg-muted" />
                <a href={`/cours/fichier/${a.id}`} download className="break-all font-medium underline underline-offset-2">
                  {a.fileName}
                </a>
                <span className="text-sm text-fg-muted">({formatSize(a.sizeBytes)})</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

export function PrevNext({ spaceId, prev, next }: { spaceId: string; prev: { id: string; title: string } | null; next: { id: string; title: string } | null }) {
  if (!prev && !next) return null;
  return (
    <nav aria-label="Pages voisines" className="flex max-w-[68ch] flex-col gap-3 sm:flex-row sm:justify-between">
      {prev ? (
        <LinkButton href={`/cours/${spaceId}/${prev.id}`} className="justify-start sm:max-w-[48%] whitespace-normal">
          <ArrowLeft aria-hidden />
          <span>
            <span className="sr-only">Page précédente : </span>
            {prev.title}
          </span>
        </LinkButton>
      ) : (
        <span />
      )}
      {next ? (
        <LinkButton href={`/cours/${spaceId}/${next.id}`} className="justify-end text-right sm:max-w-[48%] whitespace-normal">
          <span>
            <span className="sr-only">Page suivante : </span>
            {next.title}
          </span>
          <ArrowRight aria-hidden />
        </LinkButton>
      ) : null}
    </nav>
  );
}

export function SommaireBlock({ space, currentId, sessionId }: { space: SpaceView; currentId: string; sessionId?: string }) {
  const nav = (
    <Sommaire spaceId={space.space.id} pages={space.pages} currentId={currentId} showStatus={seesDrafts(space.relation)} sessionId={sessionId} />
  );
  return (
    <>
      <details className="rounded-lg bg-surface border border-border lg:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 font-bold">Sommaire du cours</summary>
        <div className="px-2 pb-3">{nav}</div>
      </details>
      <div className="sticky top-20 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-lg bg-surface p-3 border border-border lg:block">
        <p className="mb-2 px-2 pt-1 text-lg font-bold">Sommaire du cours</p>
        {nav}
      </div>
    </>
  );
}

export async function PageReader({ params }: { params: Promise<{ spaceId: string; pageId: string }> }) {
  const { spaceId, pageId } = await params;
  const ctx = await getContext();
  const res = await getPage(ctx, spaceId, pageId);
  if (res.kind === "denied") return <Denied />;
  if (res.kind === "missing") return <Missing />;
  const { space, page } = res;
  const isTeam = seesDrafts(space.relation);
  const tree = buildTree(space.pages);
  const { prev, next } = neighbours(tree, page.id);
  const chain = ancestors(space.pages, page.id);
  const crumbs = [
    { label: "Cours", href: "/cours" },
    { label: space.course.code, href: `/cours/${space.space.id}` },
    ...chain.map((p) => ({ label: p.title, href: `/cours/${space.space.id}/${p.id}` })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.title}
        description={`${space.course.code} ${space.course.title}, année ${space.course.yearLabel}`}
        breadcrumbs={crumbs}
        actions={
          <>
            <span className="print:hidden">
              <ExporterPdf />
            </span>
            {space.canManage ? (
              <LinkButton href={`/cours/${space.space.id}/${page.id}/editer`}>
                <PencilLine aria-hidden />
                Modifier cette page
              </LinkButton>
            ) : null}
          </>
        }
      />
      {space.status === "ARCHIVEE" ? (
        <p role="note" className="rounded-lg border border-border bg-surface-muted p-4">
          Version archivée de l’année {space.course.yearLabel}.{" "}
          {space.activeSpaceId ? <Link href={`/cours/${space.activeSpaceId}`}>Ouvrir la version active</Link> : null}
        </p>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 print:block">
        <aside aria-label="Navigation du cours" className="min-w-0 print:hidden">
          <SommaireBlock space={space} currentId={page.id} />
        </aside>
        <div className="flex min-w-0 flex-col gap-10 rounded-lg bg-surface p-5 border border-border md:p-10">
          <PageBody page={page} isTeam={isTeam} />
          {space.canManage ? (
            <div className="print:hidden">
              <JoindreFichier spaceId={space.space.id} pageId={page.id} fichiers={page.attachments} />
            </div>
          ) : null}
          <div className="print:hidden">
            <PrevNext spaceId={space.space.id} prev={prev} next={next} />
          </div>
        </div>
      </div>
    </div>
  );
}
