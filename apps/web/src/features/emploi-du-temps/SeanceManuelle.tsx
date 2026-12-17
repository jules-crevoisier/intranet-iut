"use client";

import { CalendarPlus } from "lucide-react";
import { Button, Checkbox, Dialog, DialogTrigger, Select, TextArea, TextField } from "@/ui";
import { FormAction } from "@/features/administration/commun/FormAction";
import { annulerSeance, creerSeance } from "./actions-manuelles";
import { kindLabels, sessionKinds } from "./labels";

export interface ChoixSeance {
  cours: { id: string; label: string }[];
  salles: { id: string; label: string }[];
  groupes: { id: string; label: string }[];
  enseignants: { id: string; label: string }[];
}

/** Ajout d'une séance à la main dans l'emploi du temps publié (hors génération). */
export function AjouterSeance({ choix }: { choix: ChoixSeance }) {
  return (
    <DialogTrigger>
      <Button variant="secondary">
        <CalendarPlus aria-hidden />
        Ajouter une séance
      </Button>
      <Dialog
        size="lg"
        title="Ajouter une séance"
        description="La séance est publiée tout de suite. Les règles de grille et de conflit sont contrôlées, et les personnes concernées sont prévenues."
      >
        <FormAction action={creerSeance} submitLabel="Ajouter la séance">
          <Select label="Matière" name="coursId" isRequired options={choix.cours} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type de séance" name="type" isRequired defaultSelectedKey="TD" options={sessionKinds.map((k) => ({ id: k, label: kindLabels[k] ?? k }))} />
            <Select label="Salle (facultatif)" name="salleId" options={[{ id: "", label: "Aucune salle" }, ...choix.salles]} defaultSelectedKey="" />
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(11rem,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <TextField label="Jour" name="date" type="date" isRequired />
            <TextField label="Heure de début" name="debut" type="time" isRequired description="Un créneau de la grille, par exemple 09:45." />
            <TextField label="Heure de fin" name="fin" type="time" isRequired />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="font-medium">
              Groupes <span className="font-bold text-danger-fg">*</span>
            </legend>
            <div className="grid max-h-44 gap-2 overflow-auto sm:grid-cols-2">
              {choix.groupes.map((g) => (
                <Checkbox key={g.id} name="groupeIds" value={g.id}>
                  {g.label}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="font-medium">Enseignants</legend>
            <div className="grid max-h-44 gap-2 overflow-auto sm:grid-cols-2">
              {choix.enseignants.map((t) => (
                <Checkbox key={t.id} name="enseignantIds" value={t.id}>
                  {t.label}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <TextArea label="Motif de l’ajout" name="motif" isRequired rows={2} description="Communiqué aux étudiants et aux enseignants concernés." />
          <TextArea label="Motif de la dérogation (si une règle l’autorise)" name="derogation" rows={2} description="Seulement si le contrôle signale un dépassement de capacité." />
        </FormAction>
      </Dialog>
    </DialogTrigger>
  );
}

/** Annulation d'une séance publiée, avec motif obligatoire. */
export function AnnulerSeance({ sessionId, titre }: { sessionId: string; titre: string }) {
  return (
    <DialogTrigger>
      <Button variant="secondary">Annuler la séance</Button>
      <Dialog title="Annuler cette séance ?" description={`« ${titre} » restera visible comme annulée. Les étudiants et les enseignants concernés seront prévenus.`}>
        <FormAction action={annulerSeance.bind(null, sessionId)} submitLabel="Annuler la séance">
          <TextArea label="Motif de l’annulation" name="motif" isRequired rows={3} />
        </FormAction>
      </Dialog>
    </DialogTrigger>
  );
}
