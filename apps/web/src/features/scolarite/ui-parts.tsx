import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, EmptyState, LinkButton, SectionNav, Skeleton, SkeletonGroup, type Tone } from "@/ui";
import { GLOSSAIRE } from "./libelles";
import * as droits from "./permissions";
import type { RoleDb } from "./permissions";

export const FIL = [
  { label: "Ma journée", href: "/" },
  { label: "Scolarité", href: "/scolarite" },
];

export const fil = (label: string, href: string) => [...FIL, { label, href }];

interface Entree {
  href: string;
  label: string;
  /** Rubrique secondaire : pas d'onglet (sauf quand on y est), lien depuis l'accueil de la scolarité. */
  secondaire?: boolean;
  aide?: string;
}

/** Entrées de navigation du module selon le rôle. */
export function entreesNav(role: RoleDb): Entree[] {
  const e: Entree[] = [{ href: "/scolarite", label: "Accueil" }];
  if (droits.estEtudiant(role)) {
    e.push(
      { href: "/scolarite/absences", label: "Mes absences" },
      { href: "/scolarite/notes", label: "Mes notes" },
      { href: "/scolarite/semestre", label: "Mon semestre" },
      { href: "/scolarite/rattrapages", label: "Rattrapages", secondaire: true, aide: "Demander à rattraper une épreuve manquée" },
      { href: "/scolarite/examens", label: "Examens", secondaire: true, aide: "Dates et salles de vos épreuves" },
      { href: "/scolarite/sae", label: "SAÉ", secondaire: true, aide: "Vos situations d’apprentissage et leurs rendus" },
      { href: "/scolarite/stages", label: "Stages", secondaire: true, aide: "Déclarer et suivre votre stage" },
      { href: "/scolarite/documents", label: "Documents", secondaire: true, aide: "Attestation de scolarité, relevé de notes" },
    );
    return e;
  }
  if (droits.peutFaireAppel(role)) e.push({ href: "/scolarite/appel", label: "Appel" });
  if (droits.peutVoirAbsencesGroupe(role)) e.push({ href: "/scolarite/absences", label: "Absences" });
  if (droits.estSecretariat(role)) e.push({ href: "/scolarite/justificatifs", label: "Justificatifs" }, { href: "/scolarite/documents", label: "Documents" });
  if (droits.peutConsulterNotes(role)) e.push({ href: "/scolarite/notes", label: "Évaluations et notes" }, { href: "/scolarite/sae", label: "SAÉ" });
  if (droits.peutVoirEffectifs(role)) e.push({ href: "/scolarite/effectifs", label: "Effectifs" });
  if (droits.peutVoirValidation(role)) {
    e.push({ href: "/scolarite/semestre", label: "Validation" }, { href: "/scolarite/jury", label: "Jury" });
  }
  e.push({ href: "/scolarite/rattrapages", label: "Rattrapages" }, { href: "/scolarite/examens", label: "Examens" }, { href: "/scolarite/stages", label: "Stages" });
  if (droits.peutParametrer(role)) e.push({ href: "/scolarite/regles", label: "Règles et paramètres" });
  return e;
}

/** Navigation secondaire du module : défile à l'horizontale sur mobile. */
export function SousNav({ role, courant }: { role: RoleDb; courant: string }) {
  const items = entreesNav(role).filter((e) => !e.secondaire || e.href === courant);
  return <SectionNav label="Sections de la scolarité" items={items.map((e) => ({ href: e.href, label: e.label, current: e.href === courant }))} />;
}

/** Glossaire accessible depuis chaque écran (liste de définitions repliable). */
export function Glossaire() {
  return (
    <details className="rounded-lg border border-border bg-surface p-4">
      <summary className="min-h-6 cursor-pointer font-medium">Glossaire des abréviations (UE, MCC, ADM…)</summary>
      <dl className="mt-3 grid gap-x-6 gap-y-2 md:grid-cols-2">
        {GLOSSAIRE.map((g) => (
          <div key={g.terme}>
            <dt className="font-medium">{g.terme}</dt>
            <dd className="text-fg-muted">{g.sens}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6">{children}</div>;
}

export function ChargementPage() {
  return (
    <SkeletonGroup label="Chargement de la page" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-10 w-full max-w-xl" />
      <Skeleton className="h-64 w-full" />
    </SkeletonGroup>
  );
}

export function AccesRefuse({ detail }: { detail?: string }) {
  return (
    <EmptyState
      icon={Lock}
      title="Cette page n’est pas disponible pour votre rôle"
      description={detail ?? "Changez de rôle de démonstration ou retournez à l’accueil de la scolarité."}
      action={<LinkButton href="/scolarite">Retour à l’accueil de la scolarité</LinkButton>}
    />
  );
}

/** Statut d'absence : libellé et icône, jamais la couleur seule. */
export function BadgeAbsence({ statut }: { statut: string }) {
  const m: Record<string, { tone: Tone; label: string }> = {
    NON_JUSTIFIEE: { tone: "danger", label: "Non justifiée" },
    DEPOSE: { tone: "info", label: "Justificatif déposé" },
    COMPLEMENT: { tone: "warning", label: "Pièce complémentaire demandée" },
    JUSTIFIEE: { tone: "success", label: "Justifiée" },
    REFUSEE: { tone: "danger", label: "Justificatif refusé" },
  };
  const x = m[statut] ?? m.NON_JUSTIFIEE!;
  return <StatusBadge tone={x.tone}>{x.label}</StatusBadge>;
}

export function BadgeUE({ statut }: { statut: string }) {
  const m: Record<string, { tone: Tone; label: string }> = {
    VALIDEE: { tone: "success", label: "Validée" },
    COMPENSEE: { tone: "success", label: "Compensée" },
    NON_VALIDEE: { tone: "danger", label: "Non validée" },
    EN_ATTENTE: { tone: "neutral", label: "En attente de jury" },
  };
  const x = m[statut] ?? m.EN_ATTENTE!;
  return <StatusBadge tone={x.tone}>{x.label}</StatusBadge>;
}

export function BadgeSemestre({ statut }: { statut: string }) {
  const m: Record<string, { tone: Tone; label: string }> = {
    VALIDE: { tone: "success", label: "Semestre validé" },
    NON_VALIDE: { tone: "danger", label: "Semestre non validé" },
    EN_ATTENTE: { tone: "neutral", label: "En attente de résultats" },
  };
  const x = m[statut] ?? m.EN_ATTENTE!;
  return <StatusBadge tone={x.tone}>{x.label}</StatusBadge>;
}

export function BadgeEvaluation({ etat }: { etat: string }) {
  const m: Record<string, { tone: Tone; label: string }> = {
    SANS_DATE: { tone: "neutral", label: "Sans date" },
    PLANIFIEE: { tone: "neutral", label: "Planifiée" },
    PASSEE: { tone: "warning", label: "Passée, sans note" },
    EN_CORRECTION: { tone: "info", label: "En correction" },
    NOTEE: { tone: "info", label: "Notée, non publiée" },
    PUBLIEE: { tone: "success", label: "Publiée" },
  };
  const x = m[etat] ?? m.SANS_DATE!;
  return <StatusBadge tone={x.tone}>{x.label}</StatusBadge>;
}

/** Valeur d'un compteur, avec son libellé en clair. */
export function Chiffre({ label, valeur, aide }: { label: string; valeur: string; aide?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{valeur}</dd>
      {aide ? <dd className="text-sm text-fg-subtle">{aide}</dd> : null}
    </div>
  );
}
