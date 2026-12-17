import { Button, Select, type Option } from "@/ui";

export const formatDate = (d: Date) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(d);
export const formatDateCourte = (d: Date) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
export const formatInstant = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

/** Choix de l'année par formulaire GET (adresse partageable, fonctionne sans JavaScript). */
export function SelecteurAnnee({ action, annees, courante }: { action: string; annees: { id: string; label: string }[]; courante: string }) {
  const options: Option[] = annees.map((a) => ({ id: a.id, label: a.label }));
  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-3">
      <Select label="Année universitaire" name="annee" options={options} defaultSelectedKey={courante} className="w-64" />
      <Button type="submit" variant="secondary">
        Afficher
      </Button>
    </form>
  );
}

export const libellesRole: Record<string, string> = {
  ETUDIANT: "Étudiant",
  ENSEIGNANT: "Enseignant",
  VACATAIRE: "Vacataire",
  RESPONSABLE_EDT: "Responsable de l’emploi du temps",
  RESPONSABLE_FORMATION: "Responsable de formation",
  CHEF_DEPARTEMENT: "Chef de département",
  GESTIONNAIRE: "Gestionnaire",
  SECRETARIAT: "Secrétariat",
  DIRECTION: "Direction",
  ADMIN: "Administrateur",
};

export const libellesNiveau: Record<string, string> = { ETABLISSEMENT: "Établissement", COMPOSANTE: "Composante", DEPARTEMENT: "Département" };
