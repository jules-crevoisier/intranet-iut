"use client";

import { useRef, useState, useTransition } from "react";
import { Button, StatusBadge } from "@/ui";
import { enregistrerAppel, type ResultatAction } from "./actions";
import { FormMessage } from "./form-message";
import type { EtudiantAppel } from "./queries";

type Statut = "PRESENT" | "ABSENT" | "RETARD";

interface Ligne {
  statut: Statut;
  minutes: string;
}

const OPTIONS: { valeur: Statut; label: string; touche: string }[] = [
  { valeur: "PRESENT", label: "Présent", touche: "P" },
  { valeur: "ABSENT", label: "Absent", touche: "A" },
  { valeur: "RETARD", label: "Retard", touche: "R" },
];

interface Props {
  sessionId: string;
  etudiants: EtudiantAppel[];
  dureeMin: number;
  /** Lecture seule : appel clos depuis plus de 48 h, ou absences connectées. */
  verrouille: string | null;
  deja: boolean;
}

export function AppelForm({ sessionId, etudiants, dureeMin, verrouille, deja }: Props) {
  const [lignes, setLignes] = useState<Record<string, Ligne>>(() =>
    Object.fromEntries(etudiants.map((e) => [e.id, { statut: e.statut, minutes: String(e.minutes) }])),
  );
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [enCours, demarrer] = useTransition();
  const refs = useRef<Record<string, HTMLFieldSetElement | null>>({});

  const maj = (id: string, p: Partial<Ligne>) => setLignes((l) => ({ ...l, [id]: { ...l[id]!, ...p } }));
  // Avant un « Tous présents / absents », on garde l'état précédent pour pouvoir l'annuler.
  const [avant, setAvant] = useState<Record<string, Ligne> | null>(null);
  const tous = (statut: Statut) =>
    setLignes((l) => {
      setAvant(l);
      return Object.fromEntries(Object.entries(l).map(([id, v]) => [id, { ...v, statut }]));
    });
  const annuler = () => {
    if (avant) setLignes(avant);
    setAvant(null);
  };
  const nbAbsents = Object.values(lignes).filter((l) => l.statut === "ABSENT").length;
  const nbRetards = Object.values(lignes).filter((l) => l.statut === "RETARD").length;

  function envoyer(cloturer: boolean) {
    const payload = etudiants.map((e) => {
      const l = lignes[e.id]!;
      return { studentId: e.id, statut: l.statut, minutes: l.statut === "RETARD" ? Number(l.minutes) : undefined };
    });
    demarrer(async () => setRetour(await enregistrerAppel({ sessionId, lignes: payload, cloturer })));
  }

  /** Raccourcis P, A, R sur une ligne : change le statut sans souris. */
  function touche(ev: React.KeyboardEvent, id: string, index: number) {
    if (verrouille || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const cible = ev.target as HTMLElement;
    if (cible instanceof HTMLInputElement && cible.type === "number") return;
    const o = OPTIONS.find((x) => x.touche.toLowerCase() === ev.key.toLowerCase());
    if (o) {
      ev.preventDefault();
      maj(id, { statut: o.valeur });
      refs.current[id]?.querySelector<HTMLInputElement>(`input[value="${o.valeur}"]`)?.focus();
    } else if (ev.key === "ArrowDown" && ev.shiftKey) {
      ev.preventDefault();
      refs.current[etudiants[index + 1]?.id ?? ""]?.querySelector<HTMLInputElement>("input:checked")?.focus();
    } else if (ev.key === "ArrowUp" && ev.shiftKey) {
      ev.preventDefault();
      refs.current[etudiants[index - 1]?.id ?? ""]?.querySelector<HTMLInputElement>("input:checked")?.focus();
    }
  }

  if (etudiants.length === 0)
    return <p className="rounded-lg border border-border bg-surface p-6 text-center text-fg-muted">Aucun étudiant n’est affecté aux groupes de cette séance. Vérifiez l’affectation dans l’emploi du temps.</p>;

  return (
    <div className="flex flex-col gap-4">
      {verrouille ? (
        <p role="note" className="rounded-md bg-warning-soft px-3 py-2 text-warning-fg">
          {verrouille}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onPress={() => tous("PRESENT")} isDisabled={!!verrouille}>
          Tous présents
        </Button>
        <Button variant="secondary" onPress={() => tous("ABSENT")} isDisabled={!!verrouille}>
          Tous absents
        </Button>
        {avant ? (
          <Button variant="ghost" onPress={annuler} isDisabled={!!verrouille}>
            Annuler
          </Button>
        ) : null}
        <p className="text-fg-muted" aria-live="polite">
          {etudiants.length} étudiants : {nbAbsents} absent{nbAbsents > 1 ? "s" : ""}, {nbRetards} retard{nbRetards > 1 ? "s" : ""}.
        </p>
      </div>
      <p className="text-sm text-fg-subtle">Au clavier : Tab passe d’un étudiant au suivant, les touches P, A et R choisissent Présent, Absent ou Retard, les flèches changent aussi le statut.</p>

      <ol className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
        {etudiants.map((e, i) => {
          const l = lignes[e.id]!;
          return (
            <li key={e.id} className="flex flex-col gap-2 p-3 md:flex-row md:items-center md:justify-between md:gap-4">
              <div className="flex min-w-0 flex-col">
                <span className="font-medium">{e.nom}</span>
                <span className="text-sm text-fg-subtle">
                  {e.numero ? `N° ${e.numero}` : ""}
                  {e.note ? ` ${e.note}` : ""}
                </span>
                {e.justifie ? <StatusBadge tone="success">Absence déjà justifiée</StatusBadge> : null}
              </div>
              <fieldset
                ref={(n) => {
                  refs.current[e.id] = n;
                }}
                disabled={!!verrouille}
                className="flex flex-wrap items-center gap-2"
              >
                <legend className="sr-only">Présence de {e.nom}</legend>
                {OPTIONS.map((o) => (
                  <label
                    key={o.valeur}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-base has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent md:min-h-9 ${l.statut === o.valeur ? "border-accent bg-accent-soft font-medium" : "border-border-input bg-surface"}`}
                  >
                    <input
                      type="radio"
                      name={`presence-${e.id}`}
                      value={o.valeur}
                      checked={l.statut === o.valeur}
                      onChange={() => maj(e.id, { statut: o.valeur })}
                      onKeyDown={(ev) => touche(ev, e.id, i)}
                      className="size-4 accent-[var(--accent)]"
                    />
                    {o.label}
                  </label>
                ))}
                {l.statut === "RETARD" ? (
                  <label className="flex items-center gap-2 text-base">
                    <span>Durée (min)</span>
                    <input
                      type="number"
                      min={1}
                      max={dureeMin}
                      value={l.minutes}
                      onChange={(ev) => maj(e.id, { minutes: ev.target.value })}
                      aria-label={`Durée du retard de ${e.nom}, en minutes`}
                      className="min-h-11 w-20 rounded-md border border-border-input bg-surface px-2 text-base md:min-h-9"
                    />
                  </label>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <FormMessage etat={retour} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onPress={() => envoyer(true)} isDisabled={enCours || !!verrouille}>
          {deja ? "Enregistrer la correction" : "Clore l’appel"}
        </Button>
        {!deja ? (
          <Button variant="secondary" onPress={() => envoyer(false)} isDisabled={enCours || !!verrouille}>
            Enregistrer sans clore
          </Button>
        ) : null}
      </div>
    </div>
  );
}
