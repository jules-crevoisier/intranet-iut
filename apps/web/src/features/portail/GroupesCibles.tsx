"use client";

import { useEffect, useState } from "react";
import { Checkbox } from "@/ui";
import { compterDestinataires } from "./actions";

export interface GroupeChoix {
  id: string;
  label: string;
}

/** Ciblage par groupe : le nombre d'étudiants touchés s'affiche avant l'envoi. */
export function GroupesCibles({ groupes, valeur = [] }: { groupes: GroupeChoix[]; valeur?: readonly string[] }) {
  const [choisis, setChoisis] = useState<string[]>([...valeur]);
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    let annule = false;
    if (!choisis.length) {
      // Aucun groupe : rien à compter, on laisse l'état précédent sans l'écrire de façon synchrone.
      queueMicrotask(() => !annule && setTotal(null));
      return () => {
        annule = true;
      };
    }
    compterDestinataires(choisis).then((n) => !annule && setTotal(n));
    return () => {
      annule = true;
    };
  }, [choisis]);
  const bascule = (id: string, coche: boolean) => setChoisis((l) => (coche ? [...new Set([...l, id])] : l.filter((x) => x !== id)));
  if (!groupes.length) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">Groupes destinataires</legend>
      <p className="text-sm text-fg-muted">Sans groupe coché, l’annonce n’est pas limitée à un groupe. Le personnel la voit toujours.</p>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {groupes.map((g) => (
          <Checkbox key={g.id} name="groupIds" value={g.id} isSelected={choisis.includes(g.id)} onChange={(c) => bascule(g.id, c)}>
            {g.label}
          </Checkbox>
        ))}
      </div>
      <p role="status" className="font-medium">
        {choisis.length === 0 ? "Aucun groupe ciblé." : total === null ? "Calcul du nombre de destinataires…" : `Cette annonce sera vue par ${total} étudiant${total > 1 ? "s" : ""}.`}
      </p>
    </fieldset>
  );
}
