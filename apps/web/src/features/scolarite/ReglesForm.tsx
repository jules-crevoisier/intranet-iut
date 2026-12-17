"use client";

import { useActionState } from "react";
import { Button, Checkbox, Select, TextArea, TextField } from "@/ui";
import { enregistrerRegles, type ResultatAction } from "./actions";
import { soumettre } from "./soumettre";
import { FormMessage } from "./form-message";
import { CATEGORIES_JUSTIFICATIF, codesJuryVersTexte, motifsVersTexte, type ReglesScolarite } from "./regles";
import { LIBELLE_CATEGORIE_JUSTIFICATIF } from "./libelles";

const MODES = [
  { id: "autonome", label: "Autonome : l’intranet est la source" },
  { id: "connecte", label: "Connecté : un outil externe est la source (lecture seule ici)" },
];

function Groupe({ titre, children, description }: { titre: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
      <legend className="px-1 text-lg font-semibold">{titre}</legend>
      {description ? <p className="-mt-2 text-fg-muted">{description}</p> : null}
      {children}
    </fieldset>
  );
}

export function ReglesForm({ regles, peutModifier }: { regles: ReglesScolarite; peutModifier: boolean }) {
  const [etat, action, enCours] = useActionState(enregistrerRegles, null as ResultatAction | null);
  const e = etat?.erreurs ?? {};
  const dis = !peutModifier;
  const nb = (n: number) => String(n).replace(".", ",");
  const champ = (k: string, label: string, valeur: number, description?: string) => (
    <TextField key={k} name={k} label={label} defaultValue={nb(valeur)} inputMode="decimal" isDisabled={dis} description={description} isInvalid={!!e[k]} errorMessage={e[k]} />
  );
  return (
    <form onSubmit={soumettre(action)} className="flex max-w-3xl flex-col gap-6" noValidate>
      <p className="text-fg-muted">
        Version actuelle des règles : <strong>{regles.version}</strong>. Chaque enregistrement crée une nouvelle version ; les versions précédentes restent consultables dans l’historique ci-dessous. Les valeurs marquées <em>[à confirmer]</em> doivent être validées sur les textes en vigueur de votre diplôme.
      </p>

      <Groupe titre="Validation des UE et du semestre" description="Moyennes sur 20.">
        <div className="grid gap-4 sm:grid-cols-2">
          {champ("seuilUE", "Moyenne minimale pour valider une UE", regles.seuilUE, "10 par défaut [à confirmer].")}
          {champ("seuilSemestre", "Moyenne minimale du semestre pour compenser", regles.seuilSemestre, "10 par défaut [à confirmer].")}
        </div>
        <Checkbox name="compensation" defaultSelected={regles.compensation.active} isDisabled={dis}>
          Compensation entre UE d’un même semestre [à confirmer]
        </Checkbox>
        {champ("planchUE", "Moyenne plancher d’une UE compensable", regles.compensation.planchUE, "8 par défaut [à confirmer] : en dessous, l’UE n’est jamais compensée.")}
        <Select
          label="Absence à une évaluation"
          name="absenceEvaluation"
          options={[
            { id: "zero", label: "Compte zéro [à confirmer]" },
            { id: "ignorer", label: "Ignorée : la note manque, la moyenne reste provisoire" },
          ]}
          defaultSelectedKey={regles.absenceEvaluation}
          isDisabled={dis}
        />
        {champ("bonificationPlafond", "Plafond de bonification par UE (points)", regles.bonificationPlafond, "0 pour désactiver. La bonification s’ajoute à la moyenne d’UE, dans la limite de 20 [à confirmer].")}
        {champ("quorumJury", "Quorum du jury (membres présents)", regles.quorumJury, "Au moins ce nombre de membres présents, président compris, pour verrouiller le procès-verbal.")}
      </Groupe>

      <Groupe titre="Absences et justificatifs">
        <div className="grid gap-4 sm:grid-cols-2">
          {champ("seuilHeures", "Seuil d’alerte (heures non justifiées)", regles.absences.seuilHeures)}
          {champ("delaiDepotJours", "Délai de dépôt d’un justificatif (jours)", regles.absences.delaiDepotJours)}
          {champ("retardEquivalentAbsenceMin", "Retard équivalent à une absence (minutes)", regles.absences.retardEquivalentAbsenceMin, "0 : un retard ne compte jamais comme absence.")}
          {champ("conservationPieceJours", "Conservation d’une pièce après décision (jours)", regles.absences.conservationPieceJours, "Durée à fixer avec le DPO [à confirmer].")}
        </div>
        <Checkbox name="depotTardifAccepte" defaultSelected={regles.absences.depotTardifAccepte} isDisabled={dis}>
          Accepter un dépôt tardif accompagné d’un commentaire
        </Checkbox>
        <TextArea
          name="motifs"
          label="Motifs de justificatif"
          description={`Une ligne par motif : identifiant | libellé | catégorie | pièce (ou « sans pièce »). Catégories : ${CATEGORIES_JUSTIFICATIF.map((c) => `${c} (${LIBELLE_CATEGORIE_JUSTIFICATIF[c]})`).join(", ")}.`}
          rows={7}
          defaultValue={motifsVersTexte(regles.motifsJustificatif)}
          isDisabled={dis}
          isInvalid={!!e.motifs}
          errorMessage={e.motifs}
        />
      </Groupe>

      <Groupe titre="Décisions de jury" description="Codes paramétrables [à confirmer]. Une ligne par code : CODE | libellé | décision enregistrée | « motif » si un motif est obligatoire.">
        <TextArea name="codesJury" label="Codes de décision" rows={9} defaultValue={codesJuryVersTexte(regles.codesJury)} isDisabled={dis} isInvalid={!!e.codesJury} errorMessage={e.codesJury} description="Décisions possibles : VALIDE, VALIDE_PAR_COMPENSATION, AJOURNE, AJOURNE_DEFAILLANT, RATTRAPAGE, AUTORISE_A_REDOUBLER, EXCLU." />
      </Groupe>

      <Groupe titre="Source des données" description="Mode autonome ou connecté (ScoDoc, Pégase, Apogée), domaine par domaine. En mode connecté, la saisie est désactivée avec une explication.">
        <Select label="Absences" name="modeAbsences" options={MODES} defaultSelectedKey={regles.modes.absences} isDisabled={dis} />
        <Select label="Notes" name="modeNotes" options={MODES} defaultSelectedKey={regles.modes.notes} isDisabled={dis} />
        <Select label="Validation de semestre et jurys" name="modeValidation" options={MODES} defaultSelectedKey={regles.modes.validation} isDisabled={dis} />
      </Groupe>

      {dis ? null : <TextField name="note" label="Motif de la modification" description="Facultatif, 300 caractères au plus. Il est conservé avec la version dans l’historique." isInvalid={!!e.note} errorMessage={e.note} />}
      <FormMessage etat={etat} />
      {dis ? (
        <p className="text-fg-muted">Seuls le secrétariat et le responsable de formation modifient ces règles.</p>
      ) : (
        <div>
          <Button type="submit" isDisabled={enCours}>
            Enregistrer une nouvelle version
          </Button>
        </div>
      )}
    </form>
  );
}
