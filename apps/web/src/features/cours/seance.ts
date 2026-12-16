import { linkedSessionPositions } from "./markdown";

export interface ResolvablePage {
  id: string;
  title: string;
  contentMd: string;
}

function norm(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Proposition de page pour une séance qui n'a pas encore de page associée (Session.coursePageId).
 * Ce n'est qu'une aide à la saisie : l'enseignant confirme le lien, qui est alors enregistré sur la séance.
 * Ordre de recherche, du plus fiable au moins fiable :
 * 1. une page qui déclare « :::seance N » avec N = rang de la séance dans la progression ;
 * 2. une page dont le titre est celui de la séance de progression (à la casse et aux accents près).
 * Sans correspondance, on ne devine pas : l'écran propose de choisir une page.
 */
export function resolveSessionPage(pages: ResolvablePage[], item: { position: number; title: string } | null): ResolvablePage | null {
  if (!item) return null;
  const byDirective = pages.find((p) => linkedSessionPositions(p.contentMd).includes(item.position));
  if (byDirective) return byDirective;
  const wanted = norm(item.title);
  if (!wanted) return null;
  return pages.find((p) => norm(p.title) === wanted) ?? null;
}
