import { Link, StatusBadge } from "@/ui";
import type { PageRow } from "./queries";
import { buildTree, type TreeNode } from "./tree";

function Items({ nodes, spaceId, currentId, showStatus, sessionId }: { nodes: TreeNode<PageRow>[]; spaceId: string; currentId?: string; showStatus: boolean; sessionId?: string }) {
  return (
    <ol className="flex flex-col gap-0.5">
      {nodes.map((n) => {
        const current = n.id === currentId;
        return (
          <li key={n.id}>
            <div className="flex flex-wrap items-center gap-x-2">
              <Link
                href={sessionId ? `/cours/seance/${sessionId}?page=${n.id}` : `/cours/${spaceId}/${n.id}`}
                variant="quiet"
                aria-current={current ? "page" : undefined}
                className={current ? "rounded-md bg-accent-soft px-2 py-2 font-semibold text-accent-soft-fg md:py-1.5" : "rounded-md px-2 py-2 hover:bg-surface-hover md:py-1.5"}
              >
                {n.title}
              </Link>
              {showStatus && !n.published ? <StatusBadge tone="neutral">Brouillon</StatusBadge> : null}
              {showStatus && n.published && !n.live ? <StatusBadge tone="info">Programmée</StatusBadge> : null}
            </div>
            {n.children.length > 0 ? (
              <div className="ml-3 border-l border-border pl-2">
                <Items nodes={n.children} spaceId={spaceId} currentId={currentId} showStatus={showStatus} sessionId={sessionId} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Sommaire arborescent du cours : liste imbriquée, page courante signalée par aria-current et par le style. */
export function Sommaire({ spaceId, pages, currentId, showStatus, sessionId, label = "Sommaire du cours" }: { spaceId: string; pages: PageRow[]; currentId?: string; showStatus: boolean; sessionId?: string; label?: string }) {
  const tree = buildTree(pages);
  return (
    <nav aria-label={label}>
      <Items nodes={tree} spaceId={spaceId} currentId={currentId} showStatus={showStatus} sessionId={sessionId} />
    </nav>
  );
}
