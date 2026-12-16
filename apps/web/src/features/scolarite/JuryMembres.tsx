"use client";

import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import { Button, Checkbox, Select, showToast, StatusBadge } from "@/ui";
import type { ResultatAction } from "./actions";
import { ajouterMembreJury, marquerPresenceJury, retirerMembreJury } from "./actions-jury";
import { FormMessage } from "./form-message";
import type { EtatQuorum } from "./quorum";
import { useFormulaire } from "./soumettre";

export interface MembreAffiche {
  id: string;
  userId: string;
  nom: string;
  president: boolean;
  present: boolean;
}

/** Composition du jury, présence de chacun et état du quorum, avant verrouillage du procès-verbal. */
export function JuryMembres({
  periodId,
  programId,
  membres,
  enseignants,
  quorum,
  verrouille,
  peutAgir,
}: {
  periodId: string;
  programId: string;
  membres: MembreAffiche[];
  enseignants: { id: string; label: string }[];
  quorum: EtatQuorum;
  verrouille: boolean;
  peutAgir: boolean;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [etat, action, ajoutEnCours] = useActionState(ajouterMembreJury, null as ResultatAction | null);
  const soumettreAjout = useFormulaire(action, etat?.ok);
  const lancer = (fn: () => Promise<ResultatAction>) =>
    demarrer(async () => {
      const r = await fn();
      showToast({ title: r.ok ? "Fait" : "Action impossible", description: r.message, tone: r.ok ? "success" : "danger" });
      router.refresh();
    });
  const dejaConvoques = new Set(membres.map((m) => m.userId));
  const choix = enseignants.filter((e) => !dejaConvoques.has(e.id));
  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={quorum.atteint ? "success" : "warning"}>
          {quorum.atteint ? "Quorum atteint" : "Quorum non atteint"} : {quorum.presents} présent{quorum.presents > 1 ? "s" : ""} sur {quorum.requis} requis
        </StatusBadge>
        {!quorum.atteint ? <span className="text-fg-muted">{quorum.manque}</span> : null}
      </p>
      {membres.length === 0 ? (
        <p className="text-fg-muted">Aucun membre convoqué pour ce jury. Ajoutez les enseignants membres, dont le président.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {membres.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-muted px-3 py-2">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{m.nom}</span>
                {m.president ? <StatusBadge tone="info">Président</StatusBadge> : null}
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <Checkbox isSelected={m.present} isDisabled={!peutAgir || verrouille || enCours} onChange={(v) => lancer(() => marquerPresenceJury(m.id, v))}>
                  Présent
                </Checkbox>
                {peutAgir && !verrouille ? (
                  <Button variant="ghost" isDisabled={enCours} aria-label={`Retirer ${m.nom} du jury`} onPress={() => lancer(() => retirerMembreJury(m.id))}>
                    Retirer
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {peutAgir && !verrouille ? (
        <form onSubmit={soumettreAjout} className="flex max-w-xl flex-col gap-3">
          <input type="hidden" name="periodId" value={periodId} />
          <input type="hidden" name="programId" value={programId} />
          <Select label="Convoquer un enseignant" name="userId" options={choix} isInvalid={!!etat?.erreurs?.userId} errorMessage={etat?.erreurs?.userId} />
          <Checkbox name="president">Président du jury</Checkbox>
          <FormMessage etat={etat} />
          <div>
            <Button type="submit" variant="secondary" isDisabled={ajoutEnCours || choix.length === 0}>
              Ajouter au jury
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
