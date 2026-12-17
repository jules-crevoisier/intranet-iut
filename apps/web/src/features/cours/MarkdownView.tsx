import { highlight } from "./highlight";
import { Info, Lightbulb, Package, TriangleAlert, FlaskConical, CalendarClock, ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/ui";
import { CopyButton } from "./CopyButton";
import { calloutLabels, isExternalUrl, materielHref, parseMarkdown, type Block, type CalloutKind, type Inline } from "./markdown";

/**
 * Une région qui défile doit rester atteignable au clavier (RGAA 7.1, WCAG 2.1.1) : le focus est donné par
 * propagation d'attributs, car la règle de lint ne voit pas qu'il s'agit d'une région nommée.
 */
const scrollFocus = { tabIndex: 0 } as const;

const calloutStyle: Record<CalloutKind, { icon: typeof Info; box: string }> = {
  info: { icon: Info, box: "border-accent bg-accent-soft text-accent-soft-fg" },
  attention: { icon: TriangleAlert, box: "border-warning-fg bg-warning-soft text-warning-fg" },
  astuce: { icon: Lightbulb, box: "border-success-fg bg-success-soft text-success-fg" },
  exemple: { icon: FlaskConical, box: "border-border-input bg-surface-muted text-fg" },
};

function Inlines({ nodes }: { nodes: Inline[] }): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text":
        return n.v;
      case "br":
        return <br key={i} />;
      case "strong":
        return <strong key={i}>{<Inlines nodes={n.c} />}</strong>;
      case "em":
        return <em key={i}>{<Inlines nodes={n.c} />}</em>;
      case "code":
        return (
          <code key={i} className="rounded-sm bg-surface-muted px-1.5 py-0.5 font-mono text-[0.9em] break-words">
            {n.v}
          </code>
        );
      case "link": {
        const external = isExternalUrl(n.href);
        const cls = "text-accent underline underline-offset-[3px] decoration-1 hover:decoration-2 rounded-sm break-words";
        if (external) {
          return (
            <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className={cls}>
              <Inlines nodes={n.c} />
              <ExternalLink aria-hidden className="ml-1 inline size-3.5 align-[-1px]" />
              <span className="sr-only"> (s’ouvre dans un nouvel onglet)</span>
            </a>
          );
        }
        if (n.href.startsWith("/")) {
          return (
            <Link key={i} href={n.href} className={cls}>
              <Inlines nodes={n.c} />
            </Link>
          );
        }
        return (
          <a key={i} href={n.href} className={cls}>
            <Inlines nodes={n.c} />
          </a>
        );
      }
      case "image":
        if (!n.src) return <span key={i}>{n.alt ? `[Image non valide : ${n.alt}]` : "[Image non valide]"}</span>;
        return (
          // Le contenu vient des enseignants : adresses vérifiées par safeUrl, pas d'optimisation d'image côté Next.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={n.src} alt={n.decorative ? "" : n.alt} loading="lazy" className="my-3 block h-auto max-w-full rounded-md border border-border" />
        );
    }
  });
}

function Blocks({ blocks, shift, sessionId }: { blocks: Block[]; shift: number; sessionId?: string }): ReactNode {
  return blocks.map((b, i) => {
    switch (b.t) {
      case "heading": {
        const Tag = `h${Math.min(6, b.level + shift)}` as "h2";
        const size = ["", "text-[1.625rem]", "text-[1.625rem]", "text-[1.3125rem]", "text-lg", "text-base", "text-base"][Math.min(6, b.level + shift)];
        return (
          <Tag key={i} id={b.id} className={cn("scroll-mt-24 font-bold leading-snug mt-10 mb-3 first:mt-0", size)}>
            <Inlines nodes={b.c} />
          </Tag>
        );
      }
      case "paragraph":
        return (
          <p key={i} className="my-4 leading-[1.75]">
            <Inlines nodes={b.c} />
          </p>
        );
      case "code":
        return (
          <div key={i} className="my-5 rounded-lg border border-border bg-surface-muted">
            <div className="flex items-center justify-between gap-3 px-3 py-1.5">
              <span className="text-sm text-fg-muted">{b.lang ? `Code ${b.lang}` : "Code"}</span>
              <CopyButton text={b.v} label={b.lang ? `Copier le code ${b.lang}` : "Copier le code"} />
            </div>
            <div role="region" aria-label={b.lang ? `Bloc de code ${b.lang}, défilement horizontal possible` : "Bloc de code, défilement horizontal possible"} {...scrollFocus} className="relative overflow-x-auto rounded-b-lg">
              <pre className="px-4 pb-4 pt-1 text-sm leading-relaxed">
                <code className="font-mono">
                  {highlight(b.v, b.lang).map((t, k) => (t.k ? <span key={k} className={`tk-${t.k}`}>{t.v}</span> : t.v))}
                </code>
              </pre>
            </div>
          </div>
        );
      case "list": {
        const Tag = b.ordered ? "ol" : "ul";
        return (
          <Tag key={i} start={b.ordered ? b.start : undefined} className={cn("my-4 flex flex-col gap-1.5 pl-6 leading-[1.7]", b.ordered ? "list-decimal" : "list-disc")}>
            {b.items.map((it, k) => (
              <li key={k} className="pl-1 [&>p]:my-1">
                <Blocks blocks={it} shift={shift} sessionId={sessionId} />
              </li>
            ))}
          </Tag>
        );
      }
      case "quote":
        return (
          <blockquote key={i} className="my-5 rounded-md border border-border bg-surface-muted px-4 py-1 text-fg-muted">
            <Blocks blocks={b.c} shift={shift} sessionId={sessionId} />
          </blockquote>
        );
      case "table":
        return (
          <div key={i} role="region" aria-label="Tableau, défilement horizontal possible" {...scrollFocus} className="relative my-5 overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-max border-collapse text-left text-[0.95rem]">
              <thead className="border-b border-border bg-surface">
                <tr>
                  {b.head.map((h, k) => (
                    <th key={k} scope="col" className="border-b border-border px-3 py-2 font-semibold" style={{ textAlign: b.align[k] ?? undefined }}>
                      <Inlines nodes={h} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-border last:border-0">
                    {r.map((c, k) => (
                      <td key={k} className="px-3 py-2 align-top" style={{ textAlign: b.align[k] ?? undefined }}>
                        <Inlines nodes={c} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "callout": {
        const st = calloutStyle[b.kind];
        const Icon = st.icon;
        const kindLabel = calloutLabels[b.kind];
        return (
          <aside key={i} aria-label={kindLabel} className={cn("my-5 rounded-lg border px-4 py-3", st.box)}>
            <p className="flex items-center gap-2 font-semibold">
              <Icon aria-hidden className="size-5 shrink-0" />
              <span>
                {kindLabel}
                {b.title !== kindLabel ? ` : ${b.title}` : ""}
              </span>
            </p>
            <div className="text-fg [&>*:first-child]:mt-2 [&>*:last-child]:mb-0">
              <Blocks blocks={b.c} shift={shift} sessionId={sessionId} />
            </div>
          </aside>
        );
      }
      case "materiel":
        return (
          <aside key={i} aria-label="Matériel à emprunter" className="my-5 flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2">
              <Package aria-hidden className="size-5 shrink-0 text-fg-muted" />
              <span>
                <span className="font-semibold">Matériel à emprunter : </span>
                {b.label}
              </span>
            </p>
            <Link
              href={materielHref(b.family, sessionId)}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border-input bg-surface px-4 font-medium hover:bg-surface-muted md:min-h-9"
            >
              Emprunter
              <span className="sr-only"> : {b.label}</span>
            </Link>
          </aside>
        );
      case "seance":
        return (
          <p key={i} className="my-4 flex items-center gap-2 text-sm text-fg-muted">
            <CalendarClock aria-hidden className="size-4 shrink-0" />
            Cette page est le contenu de la séance n° {b.position} de la progression.
          </p>
        );
      case "hr":
        return <hr key={i} className="my-8 border-border" />;
    }
  });
}

/**
 * Affiche du Markdown de façon sûre : tout passe par des éléments React (aucun HTML brut).
 * `headingShift` : le titre de la page est le h1, les titres du contenu commencent donc à h2.
 */
export function MarkdownView({ source, headingShift = 1, sessionId, className }: { source: string; headingShift?: number; sessionId?: string; className?: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={cn("max-w-[68ch] text-[1.0625rem] [overflow-wrap:anywhere]", className)}>
      <Blocks blocks={blocks} shift={headingShift} sessionId={sessionId} />
    </div>
  );
}
