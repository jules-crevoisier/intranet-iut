"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, StatusBadge } from "@/ui";
import { completerJustificatif, supprimerPiece, type ResultatAction } from "./actions";
import { useFormulaire } from "./soumettre";
import { erreurPiece } from "./absences";
import { FormMessage } from "./form-message";

interface Dossier {
  id: string;
  suivi: string;
  depot: string;
  etat: "EN_ATTENTE" | "COMPLEMENT" | "DECIDE";
  decision: "ACCEPTEE" | "REFUSEE" | null;
  aPiece: boolean;
  pieceNom: string;
  complement: string;
  motif: string;
}

function Complement({ dossier }: { dossier: Dossier }) {
  const [etat, action, enCours] = useActionState(completerJustificatif, null as ResultatAction | null);
  const [piece, setPiece] = useState<{ nom: string; taille: number; type: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const f = useFormulaire(action, etat?.ok);
  return (
    <form onSubmit={f} className="flex flex-col gap-2">
      <input type="hidden" name="justificationId" value={dossier.id} />
      <input type="hidden" name="pieceNom" value={piece?.nom ?? ""} />
      <input type="hidden" name="pieceTaille" value={piece?.taille ?? ""} />
      <input type="hidden" name="pieceType" value={piece?.type ?? ""} />
      <label htmlFor={`compl-${dossier.id}`} className="text-sm font-medium">
        Pièce complémentaire demandée : {dossier.complement}
      </label>
      <input
        ref={champ}
        id={`compl-${dossier.id}`}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          if (!f) return setPiece(null);
          const err = erreurPiece(f.name, f.size, f.type);
          setErreur(err);
          setPiece(err ? null : { nom: f.name, taille: f.size, type: f.type });
        }}
        className="min-h-11 rounded-md border border-border-input bg-surface px-3 py-2 md:min-h-10"
      />
      {erreur ? <p role="alert" className="text-sm font-medium text-danger-fg">{erreur}</p> : null}
      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours || !piece}>
          Envoyer la pièce
        </Button>
      </div>
    </form>
  );
}

function Suppression({ dossier }: { dossier: Dossier }) {
  const [ouvert, setOuvert] = useState(false);
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [, demarrer] = useTransition();
  return (
    <>
      <Button variant="secondary" onPress={() => setOuvert(true)}>
        Supprimer ma pièce<span className="sr-only"> du dossier {dossier.suivi}</span>
      </Button>
      <ConfirmDialog
        title="Supprimer votre pièce ?"
        description="La pièce et le motif que vous avez indiqué seront effacés. La décision (justifiée ou non) est conservée. Cette action est définitive."
        confirmLabel="Supprimer la pièce"
        isOpen={ouvert}
        onOpenChange={setOuvert}
        onConfirm={() => demarrer(async () => setRetour(await supprimerPiece(dossier.id)))}
      />
      <FormMessage etat={retour} />
    </>
  );
}

export function SuiviDossiers({ dossiers }: { dossiers: Dossier[] }) {
  if (dossiers.length === 0) return null;
  return (
    <section aria-labelledby="suivi" className="flex flex-col gap-3">
      <h2 id="suivi" className="text-lg font-semibold">
        Suivi de mes justificatifs
      </h2>
      <p className="text-fg-muted">Seule la décision est conservée à long terme. Votre pièce est supprimée automatiquement après la durée prévue, et vous pouvez la supprimer vous-même à tout moment.</p>
      <ul className="flex flex-col gap-3">
        {dossiers.map((d) => (
          <li key={d.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">Dossier {d.suivi}</span>
              <span className="text-fg-muted">déposé le {d.depot}</span>
              {d.etat === "DECIDE" ? <StatusBadge tone={d.decision === "ACCEPTEE" ? "success" : "danger"}>{d.decision === "ACCEPTEE" ? "Justificatif accepté" : "Justificatif refusé"}</StatusBadge> : d.etat === "COMPLEMENT" ? <StatusBadge tone="warning">Pièce complémentaire demandée</StatusBadge> : <StatusBadge tone="info">En cours de traitement</StatusBadge>}
            </div>
            {d.etat === "COMPLEMENT" ? <Complement dossier={d} /> : null}
            {d.aPiece ? <Suppression dossier={d} /> : <p className="text-fg-muted">Aucune pièce conservée pour ce dossier.</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
