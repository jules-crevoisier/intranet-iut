"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";
import { Button, ConfirmDialog, Dialog, StatusBadge, TextArea } from "@/ui";
import { depublierEvaluation, enregistrerNotes, publierEvaluation, type ResultatAction } from "./actions";
import { statistiques } from "./calcul";
import { analyserImport, erreurNote, lireNombre, type StatutSaisie } from "./csv";
import { FormMessage } from "./form-message";
import { formaterNombre } from "./libelles";

export interface LigneSaisie {
  studentId: string;
  nom: string;
  numero: string;
  tiersTemps: boolean;
  demissionnaire: boolean;
  absenceNonJustifiee: boolean;
  absenceJustifiee: boolean;
  statut: StatutSaisie;
  valeur: string;
  commentaire: string;
}

interface Props {
  evaluationId: string;
  titre: string;
  bareme: number;
  publiee: boolean;
  lignes: LigneSaisie[];
  /** Raison pour laquelle la saisie est désactivée (mode connecté, droits). */
  lectureSeule: string | null;
  peutPublier: boolean;
}

const STATUTS: { valeur: StatutSaisie; label: string }[] = [
  { valeur: "NOTE", label: "Noté" },
  { valeur: "ABSENT", label: "Absent" },
  { valeur: "ABSENT_JUSTIFIE", label: "Absence justifiée" },
  { valeur: "DISPENSE", label: "Dispensé" },
  { valeur: "DEFAILLANT", label: "Défaillant" },
  { valeur: "ATTENTE", label: "En attente" },
];

function telecharger(nom: string, contenu: string) {
  const url = URL.createObjectURL(new Blob([`﻿${contenu}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

export function SaisieNotes({ evaluationId, titre, bareme, publiee, lignes: initiales, lectureSeule, peutPublier }: Props) {
  const idBase = useId();
  const [lignes, setLignes] = useState(initiales);
  const [motif, setMotif] = useState("");
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [retourPub, setRetourPub] = useState<ResultatAction | null>(null);
  const [import_, setImport] = useState("");
  const [rapportImport, setRapportImport] = useState<string[] | null>(null);
  const [confirmerPub, setConfirmerPub] = useState(false);
  const [depublier, setDepublier] = useState(false);
  const [motifDepub, setMotifDepub] = useState("");
  const [enCours, demarrer] = useTransition();
  const refs = useRef<Record<string, HTMLInputElement | null>>({});

  const maj = (id: string, p: Partial<LigneSaisie>) => setLignes((ls) => ls.map((l) => (l.studentId === id ? { ...l, ...p } : l)));
  const erreurs = useMemo(() => Object.fromEntries(lignes.map((l) => [l.studentId, erreurNote(l.statut, l.valeur, bareme)])), [lignes, bareme]);
  const stats = useMemo(
    () => statistiques(lignes.flatMap((l) => (l.statut === "NOTE" && !erreurs[l.studentId] && l.valeur !== "" ? [lireNombre(l.valeur)!] : []))),
    [lignes, erreurs],
  );
  const nbErreurs = Object.values(erreurs).filter(Boolean).length;
  const sansStatut = lignes.filter((l) => !l.demissionnaire && l.statut === "ATTENTE").length;
  const modifie = JSON.stringify(lignes) !== JSON.stringify(initiales);

  /** Entrée passe à la note de l'étudiant suivant, Maj+Entrée à la précédente. */
  function entree(ev: React.KeyboardEvent, index: number) {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    const suivante = lignes[index + (ev.shiftKey ? -1 : 1)];
    if (suivante) {
      const champ = refs.current[suivante.studentId];
      champ?.focus();
      champ?.select();
    }
  }

  function enregistrer() {
    demarrer(async () => {
      const r = await enregistrerNotes({
        evaluationId,
        motif,
        lignes: lignes.filter((l) => !l.demissionnaire).map((l) => ({ studentId: l.studentId, statut: l.statut, valeur: l.valeur, commentaire: l.commentaire })),
      });
      setRetour(r);
    });
  }

  function appliquerImport() {
    const { lignes: lus, erreurs: errs } = analyserImport(import_, bareme);
    const parNumero = new Map(lignes.map((l) => [l.numero, l]));
    const problemes = [...errs];
    const retenues = new Map<string, Partial<LigneSaisie>>();
    for (const l of lus) {
      const cible = parNumero.get(l.numero);
      if (!cible) {
        problemes.push({ ligne: l.ligne, message: `numéro ${l.numero} inconnu pour cette évaluation.` });
        continue;
      }
      retenues.set(cible.studentId, { statut: l.statut, valeur: l.valeur === null ? "" : String(l.valeur).replace(".", ","), ...(l.commentaire ? { commentaire: l.commentaire } : {}) });
    }
    // Rapport trié par ligne du tableur, pour retrouver chaque erreur dans l'ordre.
    const rapport: string[] = problemes.sort((a, b) => a.ligne - b.ligne).map((e) => `Ligne ${e.ligne} : ${e.message}`);
    // Un import avec des erreurs n'applique rien : on corrige d'abord le tableur.
    if (errs.length === 0) {
      setLignes((ls) => ls.map((l) => (retenues.has(l.studentId) ? { ...l, ...retenues.get(l.studentId)! } : l)));
      rapport.push(`${retenues.size} ligne${retenues.size > 1 ? "s" : ""} appliquée${retenues.size > 1 ? "s" : ""} au tableau. Vérifiez puis enregistrez.`);
    } else rapport.push("Aucune ligne appliquée : corrigez les erreurs ci-dessus puis recollez.");
    setRapportImport(rapport);
  }

  const modele = () => telecharger(`notes-${evaluationId}.csv`, ["numero;note;commentaire", ...lignes.map((l) => `${l.numero};${l.statut === "NOTE" ? l.valeur : ""};${l.commentaire}`)].join("\n"));

  return (
    <div className="flex flex-col gap-6">
      {lectureSeule ? (
        <p role="note" className="rounded-md bg-warning-soft px-3 py-2 text-warning-fg">
          {lectureSeule}
        </p>
      ) : null}

      <section aria-labelledby={`${idBase}-stats`} className="flex flex-wrap items-baseline gap-x-8 gap-y-2 rounded-lg border border-border bg-surface p-4">
        <h2 id={`${idBase}-stats`} className="text-lg font-semibold">
          Statistiques de la saisie
        </h2>
        {stats ? (
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {[
              ["Notes saisies", String(stats.n)],
              ["Moyenne", `${formaterNombre(stats.moyenne)} sur ${bareme}`],
              ["Médiane", formaterNombre(stats.mediane)],
              ["Écart-type", formaterNombre(stats.ecartType)],
              ["Minimum et maximum", `${formaterNombre(stats.min)} et ${formaterNombre(stats.max)}`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-fg-muted">{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-fg-muted">Aucune note saisie pour l’instant.</p>
        )}
      </section>

      <div role="region" aria-label={`Notes de ${titre}`} {...defilementFocalisable} className="relative overflow-x-auto rounded-lg border border-border bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <table className="w-full min-w-[44rem] border-collapse text-left">
          <caption className="sr-only">
            Notes de {titre}, sur {bareme}. Entrée passe à l’étudiant suivant.
          </caption>
          <thead className="bg-surface-muted">
            <tr>
              <th scope="col" className="h-11 px-4 text-sm font-medium text-fg-muted">Étudiant</th>
              <th scope="col" className="h-11 px-4 text-sm font-medium text-fg-muted">Statut</th>
              <th scope="col" className="h-11 px-4 text-sm font-medium text-fg-muted">Note sur {bareme}</th>
              <th scope="col" className="h-11 px-4 text-sm font-medium text-fg-muted">Commentaire</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => {
              const err = erreurs[l.studentId];
              const dis = !!lectureSeule || l.demissionnaire;
              return (
                <tr key={l.studentId} className="border-t border-border align-top">
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <span className="font-medium">{l.nom}</span>
                    <span className="block text-sm text-fg-subtle">N° {l.numero}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {l.tiersTemps ? <StatusBadge tone="info">Tiers-temps</StatusBadge> : null}
                      {l.absenceNonJustifiee ? <StatusBadge tone="warning">Absence non justifiée ce jour</StatusBadge> : null}
                      {l.absenceJustifiee ? <StatusBadge tone="info">Absence justifiée ce jour</StatusBadge> : null}
                      {l.demissionnaire ? <StatusBadge tone="neutral">Démissionnaire : saisie impossible</StatusBadge> : null}
                    </span>
                  </th>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Statut de ${l.nom} pour ${titre}`}
                      value={l.statut}
                      disabled={dis}
                      onChange={(ev) => maj(l.studentId, { statut: ev.target.value as StatutSaisie, ...(ev.target.value !== "NOTE" ? { valeur: "" } : {}) })}
                      className="min-h-11 w-full rounded-md border border-border-input bg-surface px-2 text-base md:min-h-10"
                    >
                      {STATUTS.map((s) => (
                        <option key={s.valeur} value={s.valeur}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2">
                    <input
                      ref={(n) => {
                        refs.current[l.studentId] = n;
                      }}
                      inputMode="decimal"
                      autoComplete="off"
                      value={l.valeur}
                      disabled={dis || (l.statut !== "NOTE" && l.statut !== "ATTENTE")}
                      aria-label={`Note de ${l.nom} pour ${titre}, sur ${bareme}`}
                      aria-invalid={!!err}
                      aria-describedby={err ? `${idBase}-e-${l.studentId}` : undefined}
                      onChange={(ev) => {
                        const valeur = ev.target.value;
                        // Saisir une note passe l'étudiant « En attente » à « Noté », sans passer par la liste de statuts.
                        maj(l.studentId, { valeur, ...(valeur.trim() !== "" && l.statut === "ATTENTE" ? { statut: "NOTE" as const } : {}) });
                      }}
                      onKeyDown={(ev) => entree(ev, i)}
                      className="min-h-11 w-28 rounded-md border border-border-input bg-surface px-3 text-right text-base tabular-nums aria-[invalid=true]:border-2 aria-[invalid=true]:border-danger disabled:opacity-60 md:min-h-10"
                    />
                    {err && l.statut === "NOTE" && l.valeur !== "" ? (
                      <p id={`${idBase}-e-${l.studentId}`} className="mt-1 text-sm font-medium text-danger-fg">
                        {err}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-2">
                    <input
                      value={l.commentaire}
                      disabled={dis}
                      maxLength={500}
                      aria-label={`Commentaire pour ${l.nom}`}
                      onChange={(ev) => maj(l.studentId, { commentaire: ev.target.value })}
                      className="min-h-11 w-full min-w-40 rounded-md border border-border-input bg-surface px-3 text-base disabled:opacity-60 md:min-h-10"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {publiee ? (
        <TextArea label="Motif de la correction" description="Obligatoire : les notes sont publiées. Les étudiants concernés sont prévenus, sans la note dans le message." rows={2} value={motif} onChange={setMotif} isDisabled={!!lectureSeule} errorMessage={retour?.erreurs?.motif} isInvalid={!!retour?.erreurs?.motif} />
      ) : null}

      {nbErreurs ? (
        <p role="alert" className="text-danger-fg">
          {nbErreurs} note{nbErreurs > 1 ? "s" : ""} à corriger avant l’enregistrement.
        </p>
      ) : null}
      <FormMessage etat={retour} />
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button onPress={enregistrer} isDisabled={!!lectureSeule || enCours || nbErreurs > 0 || !modifie}>
          Enregistrer les notes
        </Button>
        <Button variant="secondary" onPress={modele}>
          Exporter en CSV (modèle d’import)
        </Button>
      </div>

      <section aria-labelledby={`${idBase}-imp`} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 id={`${idBase}-imp`} className="text-lg font-semibold">
          Importer depuis un tableur
        </h2>
        <TextArea
          label="Collez les colonnes numéro étudiant, note, commentaire"
          description="Séparateur point-virgule, tabulation ou virgule. Notes avec virgule ou point. ABS, ABJ (absence justifiée), DISP, DEF pour les statuts ; une note vide laisse l’étudiant en attente."
          rows={5}
          value={import_}
          onChange={setImport}
          isDisabled={!!lectureSeule}
        />
        <div>
          <Button variant="secondary" onPress={appliquerImport} isDisabled={!!lectureSeule || !import_.trim()}>
            Appliquer l’import au tableau
          </Button>
        </div>
        {rapportImport ? (
          <ul role="status" className="list-disc pl-5 text-fg-muted">
            {rapportImport.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        ) : null}
      </section>

      <section aria-labelledby={`${idBase}-pub`} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <h2 id={`${idBase}-pub`} className="text-lg font-semibold">
          Publication
        </h2>
        <p>
          {publiee ? <StatusBadge tone="success">Notes publiées</StatusBadge> : <StatusBadge tone="neutral">Notes non publiées</StatusBadge>}
        </p>
        {!publiee && sansStatut > 0 ? (
          <p className="text-fg-muted">
            {sansStatut} étudiant{sansStatut > 1 ? "s" : ""} sans note ni statut : la publication est impossible tant qu’ils restent « En attente ».
          </p>
        ) : null}
        {!peutPublier ? <p className="text-fg-muted">La publication est réservée au responsable de la matière, aux responsables de formation et au secrétariat.</p> : null}
        <FormMessage etat={retourPub} />
        <div className="flex flex-wrap gap-2">
          {publiee ? (
            <Button variant="secondary" onPress={() => setDepublier(true)} isDisabled={!peutPublier || !!lectureSeule}>
              Dépublier
            </Button>
          ) : (
            <Button onPress={() => setConfirmerPub(true)} isDisabled={!peutPublier || !!lectureSeule || modifie}>
              Publier les notes
            </Button>
          )}
        </div>
        {modifie && !publiee ? <p className="text-sm text-fg-subtle">Enregistrez la saisie avant de publier.</p> : null}
      </section>

      <ConfirmDialog
        title="Publier les notes ?"
        description="Les étudiants seront prévenus. Le message ne contient pas la note : ils la consultent dans Mes notes."
        confirmLabel="Publier"
        destructive={false}
        isOpen={confirmerPub}
        onOpenChange={setConfirmerPub}
        onConfirm={() => demarrer(async () => setRetourPub(await publierEvaluation(evaluationId)))}
      />
      <Dialog title="Dépublier les notes" description="Les étudiants ne verront plus leurs notes. Un motif est obligatoire." isOpen={depublier} onOpenChange={setDepublier} size="sm">
        {({ close }) => (
          <div className="flex flex-col gap-4">
            <TextArea label="Motif" rows={3} value={motifDepub} onChange={setMotifDepub} isRequired />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onPress={close}>
                Annuler
              </Button>
              <Button
                isDisabled={!motifDepub.trim()}
                onPress={() => {
                  demarrer(async () => setRetourPub(await depublierEvaluation(evaluationId, motifDepub)));
                  close();
                }}
              >
                Dépublier
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

/** La zone qui défile doit rester atteignable au clavier. */
const defilementFocalisable = { tabIndex: 0 } as const;
