import type { PageVisibility } from "./access";
import { descendantIds, type TreePage } from "./tree";

export type DuplicationMode = "tout" | "structure" | "sans-corriges";

export const duplicationModes: { id: DuplicationMode; label: string; description: string }[] = [
  { id: "tout", label: "Tout", description: "Toutes les pages avec leur contenu." },
  { id: "structure", label: "Structure seule", description: "Les titres et l’arborescence, sans le contenu des pages." },
  { id: "sans-corriges", label: "Sans les corrigés", description: "Tout, sauf les pages dont le titre contient « corrigé » et leurs sous-pages." },
];

export interface SourcePage extends TreePage {
  slug: string;
  contentMd: string;
  visibility: PageVisibility;
  published: boolean;
}

export interface NewPage {
  /** Identifiant provisoire, remplacé à l'enregistrement. */
  tempId: string;
  /** Identifiant de la page source. */
  sourceId: string;
  /** Identifiant provisoire du parent (ou null). */
  parentTempId: string | null;
  slug: string;
  title: string;
  position: number;
  contentMd: string;
  visibility: SourcePage["visibility"];
}

const isCorrige = (title: string) => /corrig/i.test(title.normalize("NFD").replace(/[̀-ͯ]/g, ""));

/**
 * Plan de duplication d'un espace vers une nouvelle année.
 * Règles (COU-CA-03) : toutes les nouvelles pages sont créées en brouillon (l’appelant écrit `published: false`),
 * la source n’est jamais modifiée. Les parents précèdent toujours leurs enfants.
 * Les pages de visibilité « équipe » restent réservées à l'équipe ; un public « groupes » (propre à l'année) revient à « inscrits ».
 */
export function planDuplication(pages: SourcePage[], mode: DuplicationMode): NewPage[] {
  let kept = pages;
  if (mode === "sans-corriges") {
    const excluded = new Set<string>();
    for (const p of pages) {
      if (isCorrige(p.title)) {
        excluded.add(p.id);
        for (const d of descendantIds(pages, p.id)) excluded.add(d);
      }
    }
    kept = pages.filter((p) => !excluded.has(p.id));
  }
  const keptIds = new Set(kept.map((p) => p.id));
  // Une page dont le parent n'est pas conservé est écartée avec lui.
  const valid = kept.filter((p) => p.parentId === null || keptIds.has(p.parentId));
  const validIds = new Set(valid.map((p) => p.id));
  const finalPages = valid.filter((p) => p.parentId === null || validIds.has(p.parentId));

  const tempIds = new Map(finalPages.map((p) => [p.id, `new:${p.id}`]));
  const ordered: SourcePage[] = [];
  const emit = (parentId: string | null) => {
    const children = finalPages.filter((p) => p.parentId === parentId).sort((a, b) => a.position - b.position);
    for (const c of children) {
      ordered.push(c);
      emit(c.id);
    }
  };
  emit(null);

  return ordered.map((p) => ({
    tempId: tempIds.get(p.id)!,
    sourceId: p.id,
    parentTempId: p.parentId ? (tempIds.get(p.parentId) ?? null) : null,
    slug: p.slug,
    title: p.title,
    position: p.position,
    contentMd: mode === "structure" ? "" : p.contentMd,
    visibility: p.visibility === "GROUPES" ? "INSCRITS" : p.visibility,
  }));
}
