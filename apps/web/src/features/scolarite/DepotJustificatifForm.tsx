"use client";

import { useActionState, useRef, useState } from "react";
import { Button, Checkbox, Select, TextArea } from "@/ui";
import { deposerJustificatif, type ResultatAction } from "./actions";
import { soumettre } from "./soumettre";
import { erreurPiece } from "./absences";
import { FormMessage } from "./form-message";

export interface AbsenceChoix {
  id: string;
  libelle: string;
  enRetard: boolean;
}

interface Props {
  absences: AbsenceChoix[];
  motifs: { id: string; label: string; pieceRequise: boolean }[];
  delaiJours: number;
  /** Absences cochées au départ (lien depuis « Mes absences »). */
  preselection: string[];
}

export function DepotJustificatifForm({ absences, motifs, delaiJours, preselection }: Props) {
  const [etat, action, enCours] = useActionState(deposerJustificatif, null as ResultatAction | null);
  const [motif, setMotif] = useState<string>("");
  const [piece, setPiece] = useState<{ nom: string; taille: number; type: string } | null>(null);
  const [erreurPieceLocale, setErreurPieceLocale] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const e = etat?.erreurs ?? {};
  const motifChoisi = motifs.find((m) => m.id === motif);

  function choisirFichier(f: File | undefined) {
    if (!f) {
      setPiece(null);
      setErreurPieceLocale(null);
      return;
    }
    const err = erreurPiece(f.name, f.size, f.type);
    setErreurPieceLocale(err);
    setPiece(err ? null : { nom: f.name, taille: f.size, type: f.type });
    if (err && champ.current) champ.current.value = "";
  }

  if (etat?.ok)
    return (
      <div className="flex flex-col gap-4">
        <FormMessage etat={etat} />
        <p className="text-fg-muted">
          Vous pouvez suivre le traitement dans la page « Mes absences ». Seule la décision (justifiée ou non) est conservée une fois la pièce supprimée.
        </p>
      </div>
    );

  return (
    <form onSubmit={soumettre(action)} className="flex max-w-2xl flex-col gap-6" noValidate>
      <fieldset className="flex flex-col gap-3" aria-describedby={e.absenceIds ? "err-absences" : undefined}>
        <legend className="mb-1 text-sm font-medium">
          Absences concernées <span aria-hidden className="font-bold text-danger-fg">*</span><span className="sr-only"> (obligatoire)</span>
        </legend>
        {absences.length === 0 ? (
          <p className="text-fg-muted">Aucune absence à justifier pour le moment.</p>
        ) : (
          absences.map((a) => (
            <Checkbox key={a.id} name="absenceIds" value={a.id} defaultSelected={preselection.includes(a.id)}>
              {a.libelle}
              {a.enRetard ? <span className="text-fg-subtle"> (délai de {delaiJours} jours dépassé : dépôt tardif)</span> : null}
            </Checkbox>
          ))
        )}
        {e.absenceIds ? (
          <p id="err-absences" className="text-sm font-medium text-danger-fg">
            {e.absenceIds}
          </p>
        ) : null}
      </fieldset>

      <Select
        label="Motif"
        name="motifId"
        isRequired
        options={motifs.map((m) => ({ id: m.id, label: m.label }))}
        selectedKey={motif || null}
        onSelectionChange={(k) => setMotif(String(k))}
        placeholder="Choisir un motif"
        errorMessage={e.motifId}
        isInvalid={!!e.motifId}
        description="Le motif n’est visible que du secrétariat et n’est pas conservé après la suppression de la pièce."
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="piece" className="text-sm font-medium">
          Pièce justificative
          {motifChoisi ? (
            <span className="font-normal text-fg-subtle"> {motifChoisi.pieceRequise ? "(obligatoire pour ce motif)" : "(facultative pour ce motif)"}</span>
          ) : null}
        </label>
        <input
          ref={champ}
          id="piece"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          aria-describedby="aide-piece err-piece"
          aria-invalid={!!(erreurPieceLocale || e.piece)}
          onChange={(ev) => choisirFichier(ev.target.files?.[0])}
          className="min-h-11 w-full rounded-md border border-border-input bg-surface px-3 py-2 text-base file:mr-3 file:min-h-8 file:rounded-md file:border-0 file:bg-surface-muted file:px-3 file:font-medium md:min-h-10"
        />
        <p id="aide-piece" className="text-sm text-fg-subtle">
          PDF, JPEG ou PNG, 5 Mo au plus. Sur téléphone, vous pouvez prendre la photo directement. Le fichier n’est pas encore envoyé : seule sa référence est enregistrée dans cette version.
        </p>
        <p id="err-piece" className="text-sm font-medium text-danger-fg">
          {erreurPieceLocale ?? e.piece}
        </p>
        {piece ? <p className="text-sm text-fg-muted">Pièce prête : {piece.nom}</p> : null}
        <input type="hidden" name="pieceNom" value={piece?.nom ?? ""} />
        <input type="hidden" name="pieceTaille" value={piece?.taille ?? ""} />
        <input type="hidden" name="pieceType" value={piece?.type ?? ""} />
      </div>

      <TextArea label="Commentaire" name="commentaire" rows={3} maxLength={1000} errorMessage={e.commentaire} isInvalid={!!e.commentaire} description="1 000 caractères au plus. Ne détaillez pas votre état de santé." />

      <div className="flex flex-col gap-1.5">
        <Checkbox name="declaration" isInvalid={!!e.declaration}>
          Je certifie sur l’honneur que ces informations sont exactes.
        </Checkbox>
        {e.declaration ? <p className="text-sm font-medium text-danger-fg">{e.declaration}</p> : null}
      </div>

      <FormMessage etat={etat} />
      <div>
        <Button type="submit" isDisabled={enCours || absences.length === 0}>
          {enCours ? "Envoi en cours…" : "Envoyer le justificatif"}
        </Button>
      </div>
    </form>
  );
}
