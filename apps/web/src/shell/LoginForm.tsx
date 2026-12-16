"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Form } from "react-aria-components";
import { setRole, useRole } from "@/lib/session";
import { roleLabels, roles, type Role } from "@/modules/registry";
import { Button } from "@/ui/Button";
import { RadioGroup } from "@/ui/RadioGroup";

const roleDescriptions: Record<Role, string> = {
  etudiant: "Emploi du temps de ses groupes, emprunts, absences et notes.",
  enseignant: "Ses séances, ses cours, ses contraintes et ses notes à saisir.",
  "responsable-edt": "Contraintes, brouillons d’emploi du temps et diffusion.",
  "responsable-formation": "Maquette, séances du département et notes.",
  "chef-departement": "Pilotage du département : contraintes, services, séances.",
  gestionnaire: "File de matériel et réservations de salles.",
  secretariat: "Justificatifs, notes et scolarité du département.",
  direction: "Vue d’ensemble de l’établissement.",
  administrateur: "Modules, organisation, personnes et paramètres.",
};

/** Connexion de démonstration : simule le retour du SSO de l'établissement. */
export function LoginForm() {
  const router = useRouter();
  const current = useRole();
  const [chosen, setChosen] = useState<Role | null>(null);
  const value = chosen ?? current;

  return (
    <Form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        setRole(value);
        router.push("/");
      }}
    >
      <RadioGroup
        label="Se connecter en tant que"
        description="Chaque rôle change la navigation et le tableau de bord."
        value={value}
        onChange={(v) => setChosen(v as Role)}
        options={roles.map((r) => ({ value: r, label: roleLabels[r], description: roleDescriptions[r] }))}
      />
      <Button type="submit">Continuer avec le SSO de l’établissement</Button>
    </Form>
  );
}
