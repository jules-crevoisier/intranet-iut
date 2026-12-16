"use client";

import { Check, Hash, ThumbsUp } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { cn, showToast } from "@/ui";
import { basculerInteret, basculerSuiviMotCle } from "./actions-actualites";

/** « Ça m'intéresse » : bouton à bascule, avec le nombre de personnes intéressées. */
export function BoutonInteret({ id, actif, nombre }: { id: string; actif: boolean; nombre: number }) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useOptimistic({ actif, nombre }, (_s, suivant: { actif: boolean; nombre: number }) => suivant);
  return (
    <button
      type="button"
      aria-pressed={etat.actif}
      disabled={enCours}
      onClick={() =>
        demarrer(async () => {
          setEtat({ actif: !etat.actif, nombre: Math.max(0, etat.nombre + (etat.actif ? -1 : 1)) });
          const r = await basculerInteret(id);
          if (!r.ok) showToast({ title: r.message, tone: "danger" });
        })
      }
      className={cn(
        "inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm font-semibold",
        etat.actif ? "border-accent bg-accent-soft text-accent-soft-fg" : "border-border bg-surface text-fg hover:bg-surface-hover",
      )}
    >
      {etat.actif ? <Check aria-hidden className="size-4" /> : <ThumbsUp aria-hidden className="size-4" />}
      Ça m’intéresse
      {etat.nombre > 0 ? <span className="tabular-nums text-fg-muted">· {etat.nombre}</span> : null}
    </button>
  );
}

/** Mot-clé d'une annonce : lien de filtre et bouton pour le suivre. */
export function MotCle({ tag, suivi, href }: { tag: string; suivi: boolean; href: string }) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useOptimistic(suivi, (_s, suivant: boolean) => suivant);
  return (
    <span className="inline-flex items-center overflow-hidden rounded-md border border-border bg-surface text-sm">
      <a href={href} className="inline-flex min-h-8 items-center gap-1 px-2 font-medium text-fg no-underline hover:bg-surface-hover">
        <Hash aria-hidden className="size-3.5 text-fg-muted" />
        {tag}
      </a>
      <button
        type="button"
        aria-pressed={etat}
        aria-label={`${etat ? "Ne plus suivre" : "Suivre"} le mot-clé ${tag}`}
        disabled={enCours}
        onClick={() =>
          demarrer(async () => {
            setEtat(!etat);
            const r = await basculerSuiviMotCle(tag);
            showToast({ title: r.message, tone: r.ok ? "success" : "danger" });
          })
        }
        className={cn("min-h-8 border-l border-border px-2 font-semibold", etat ? "bg-accent-soft text-accent-soft-fg" : "text-fg-muted hover:bg-surface-hover hover:text-fg")}
      >
        {etat ? "Suivi" : "Suivre"}
      </button>
    </span>
  );
}
