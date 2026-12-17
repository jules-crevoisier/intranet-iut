"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, IconButton, Select, StatusBadge, TextField } from "@/ui";
import { createPage, movePage } from "./actions";
import { ImporterDocument } from "./ImporterDocument";
import { buildTree, descendantIds, flattenTree, moveToParent, moveWithinParent, pathLabel, type TreePage } from "./tree";

interface Item extends TreePage {
  published: boolean;
  /** Publiée mais pas encore visible (publication programmée). */
  scheduled?: boolean;
}

const ROOT = "__racine__";

/**
 * Réordonnancement du sommaire au clavier : Monter, Descendre, Déplacer vers. Pas de glisser-déposer.
 * L'état local est mis à jour tout de suite (le focus reste sur le bouton), puis confirmé par le serveur.
 */
export function TocOrganizer({ spaceId, pages }: { spaceId: string; pages: Item[] }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(pages);
  const [announce, setAnnounce] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const focusTarget = useRef<string | null>(null);

  const [moveId, setMoveId] = useState<string | null>(null);
  const [dest, setDest] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [parent, setParent] = useState<string>(ROOT);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (focusTarget.current) {
      document.getElementById(focusTarget.current)?.focus();
      focusTarget.current = null;
    }
  }, [items]);

  const flat = flattenTree(buildTree(items));

  function describe(next: Item[], id: string) {
    const page = next.find((p) => p.id === id)!;
    const sibs = next.filter((p) => p.parentId === page.parentId).sort((a, b) => a.position - b.position);
    return `« ${page.title} » est en position ${sibs.findIndex((p) => p.id === id) + 1} sur ${sibs.length}.`;
  }

  function submit(id: string, input: Parameters<typeof movePage>[0], next: Item[], focusId: string) {
    const previous = items;
    setItems(next);
    setError(null);
    focusTarget.current = focusId;
    setAnnounce(describe(next, id));
    start(async () => {
      const res = await movePage(input);
      if (!res.ok) {
        setItems(previous);
        setError(res.error);
        setAnnounce(`Déplacement annulé : ${res.error}`);
      }
    });
  }

  function step(id: string, dir: "up" | "down") {
    const next = moveWithinParent(items, id, dir === "up" ? -1 : 1);
    const page = items.find((p) => p.id === id)!;
    if (!next) {
      setAnnounce(`« ${page.title} » est déjà en ${dir === "up" ? "première" : "dernière"} position.`);
      return;
    }
    submit(id, { spaceId, pageId: id, move: dir }, next, `mv-${id}-${dir}`);
  }

  function moveTo() {
    if (!moveId || dest === null) {
      setError("Choisissez la page à déplacer et sa destination.");
      return;
    }
    const parentId = dest === ROOT ? null : dest;
    const next = moveToParent(items, moveId, parentId);
    if (!next) {
      setError("Ce déplacement n’est pas possible (la page est déjà là, ou la destination est l’une de ses sous-pages).");
      return;
    }
    submit(moveId, { spaceId, pageId: moveId, move: "parent", parentId }, next, `mv-${moveId}-up`);
    setMoveId(null);
    setDest(null);
  }

  const forbidden = moveId ? new Set([moveId, ...descendantIds(items, moveId)]) : new Set<string>();
  const pageOptions = flat.map((p) => ({ id: p.id, label: pathLabel(items, p.id) }));
  const destOptions = [{ id: ROOT, label: "À la racine du cours" }, ...pageOptions.filter((o) => !forbidden.has(o.id))];

  async function create() {
    setTitleError(undefined);
    setCreating(true);
    const res = await createPage({ spaceId, parentId: parent === ROOT ? null : parent, title });
    setCreating(false);
    if (res.ok) router.push(`/cours/${spaceId}/${res.pageId}/editer`);
    else setTitleError(res.error);
  }

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="org-ordre" className="flex flex-col gap-3">
        <h3 id="org-ordre" className="text-base font-semibold">
          Ordre des pages
        </h3>
        {items.length === 0 ? (
          <p className="text-fg-muted">Aucune page pour le moment. Créez la première ci-dessous.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {flat.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 py-1.5 pr-2" style={{ paddingLeft: `${0.75 + n.depth * 1.25}rem` }}>
                <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                  <span className="break-words">{n.title}</span>
                  {!n.published ? <StatusBadge tone="neutral">Brouillon</StatusBadge> : n.scheduled ? <StatusBadge tone="info">Programmée</StatusBadge> : null}
                </span>
                <span className="flex shrink-0">
                  <IconButton id={`mv-${n.id}-up`} label={`Monter « ${n.title} »`} icon={<ArrowUp aria-hidden />} onPress={() => step(n.id, "up")} />
                  <IconButton id={`mv-${n.id}-down`} label={`Descendre « ${n.title} »`} icon={<ArrowDown aria-hidden />} onPress={() => step(n.id, "down")} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <p role="status" aria-live="polite" className="min-h-6 text-sm text-fg-muted">
          {announce}
        </p>
        {error ? (
          <p role="alert" className="text-sm font-medium text-danger-fg">
            {error}
          </p>
        ) : null}
      </section>

      {items.length > 1 ? (
        <section aria-labelledby="org-deplacer" className="flex flex-col gap-3">
          <h3 id="org-deplacer" className="text-base font-semibold">
            Déplacer une page vers un autre chapitre
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Page à déplacer" options={pageOptions} selectedKey={moveId} onSelectionChange={(k) => { setMoveId(k as string); setDest(null); }} placeholder="Choisir une page" />
            <Select label="Déplacer vers" options={destOptions} selectedKey={dest} onSelectionChange={(k) => setDest(k as string)} placeholder="Choisir la destination" isDisabled={!moveId} />
          </div>
          <div>
            <Button variant="secondary" onPress={moveTo}>
              Déplacer
            </Button>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="org-creer" className="flex flex-col gap-3">
        <h3 id="org-creer" className="text-base font-semibold">
          Nouvelle page
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Titre de la page" description="3 à 150 caractères, unique dans son chapitre." value={title} onChange={setTitle} errorMessage={titleError} isInvalid={!!titleError} />
          <Select label="Emplacement" options={[{ id: ROOT, label: "À la racine du cours" }, ...pageOptions]} selectedKey={parent} onSelectionChange={(k) => setParent(k as string)} />
        </div>
        <div>
          <Button onPress={create} isPending={creating}>
            {creating ? "Création…" : "Créer la page et l’écrire"}
          </Button>
        </div>
      </section>

      <ImporterDocument spaceId={spaceId} />
    </div>
  );
}
