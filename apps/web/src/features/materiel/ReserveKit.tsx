"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Dialog, IconButton, showToast } from "@/ui";
import { reserveSessionKitAction } from "./actions";

export interface FamilleKit {
  id: string;
  name: string;
  total: number;
}

/**
 * Réservation de toute une liste de matériel pour une séance, en une fois :
 * l'enseignant qui connaît sa liste règle les quantités de chaque famille et valide une seule fois.
 */
export function ReserveKitButton({ sessionId, sessionLabel, familles, dejaReserve }: { sessionId: string; sessionLabel: string; familles: FamilleKit[]; dejaReserve: boolean }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [quantites, setQuantites] = useState<Record<string, number>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const total = Object.values(quantites).reduce((a, b) => a + b, 0);
  const regler = (id: string, max: number, delta: number) => setQuantites((q) => ({ ...q, [id]: Math.max(0, Math.min(max, (q[id] ?? 0) + delta)) }));

  return (
    <>
      <Button variant={dejaReserve ? "secondary" : "primary"} onPress={() => setOuvert(true)}>
        {dejaReserve ? "Réserver autre chose" : "Réserver du matériel"}
        <span className="sr-only"> : {sessionLabel}</span>
      </Button>
      <Dialog
        title="Réserver du matériel pour la séance"
        description={`${sessionLabel}. Le matériel est bloqué pour toute la séance ; vous le retirez au comptoir.`}
        isOpen={ouvert}
        onOpenChange={(o) => {
          setOuvert(o);
          if (!o) setErreur(null);
        }}
      >
        {({ close }) => (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setErreur(null);
              demarrer(async () => {
                const lines = Object.entries(quantites)
                  .filter(([, q]) => q > 0)
                  .map(([categoryId, quantity]) => ({ categoryId, quantity }));
                const r = await reserveSessionKitAction({ sessionId, lines });
                if (r.ok) {
                  showToast({ title: `${r.count} exemplaire${r.count > 1 ? "s" : ""} réservé${r.count > 1 ? "s" : ""}`, description: sessionLabel, tone: "success" });
                  setQuantites({});
                  close();
                  router.refresh();
                } else setErreur(r.error);
              });
            }}
          >
            <ul className="flex flex-col gap-2">
              {familles.map((f) => {
                const q = quantites[f.id] ?? 0;
                return (
                  <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted px-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-medium">{f.name}</span>
                      <span className="block text-sm text-fg-muted">{f.total} au parc</span>
                    </span>
                    <span className="flex items-center gap-1" role="group" aria-label={`Quantité : ${f.name}`}>
                      <IconButton label={`Retirer un exemplaire : ${f.name}`} icon={<Minus aria-hidden className="size-4" />} isDisabled={q === 0} onPress={() => regler(f.id, f.total, -1)} />
                      <output aria-live="polite" className="w-8 text-center text-lg font-semibold tabular-nums">
                        {q}
                      </output>
                      <IconButton label={`Ajouter un exemplaire : ${f.name}`} icon={<Plus aria-hidden className="size-4" />} isDisabled={q >= Math.min(30, f.total)} onPress={() => regler(f.id, Math.min(30, f.total), 1)} />
                    </span>
                  </li>
                );
              })}
            </ul>
            {erreur ? (
              <p role="alert" className="text-danger-fg">
                {erreur}
              </p>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <span className="text-fg-muted">{total === 0 ? "Rien de choisi" : `${total} exemplaire${total > 1 ? "s" : ""} choisi${total > 1 ? "s" : ""}`}</span>
              <span className="flex gap-2">
                <Button variant="secondary" onPress={close}>
                  Annuler
                </Button>
                <Button type="submit" isDisabled={enCours || total === 0}>
                  Réserver
                </Button>
              </span>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
