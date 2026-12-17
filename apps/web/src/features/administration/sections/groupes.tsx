import { inTenant, type ServerContext } from "@/server/context";
import { Card, EmptyState, Select, TextField } from "@/ui";
import { creerGroupe, modifierGroupe, supprimerGroupe } from "../actions";
import { DialogueModifier } from "../commun/DialogueModifier";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { departementImpose } from "../droits";
import { un, type Recherche } from "../PageAdmin";
import { SelecteurAnnee } from "./commun";

const libellesKind: Record<string, string> = { PROMOTION: "Promotion", TD: "Groupe de TD", TP: "Groupe de TP" };

export async function ContenuGroupes(ctx: ServerContext, p: Recherche) {
  const imposee = departementImpose(ctx.role, ctx.scopeId);
  const d = await inTenant(ctx, async (tx) => {
    const annees = await tx.academicYear.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { startsOn: "desc" } });
    const annee = annees.find((a) => a.id === un(p.annee)) ?? annees.find((a) => a.current) ?? annees[0];
    if (!annee) return { annees, annee: undefined, groupes: [], programmes: [], effectifs: new Map<string, number>(), deps: new Map<string, string>() };
    const [groupes, programmes, effectifs, deps] = await Promise.all([
      tx.group.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: annee.id, ...(imposee ? { departmentId: imposee } : {}) },
        include: { program: { select: { code: true, name: true } } },
      }),
      tx.program.findMany({ where: { organizationId: ctx.organizationId, ...(imposee ? { departmentId: imposee } : {}) }, orderBy: { code: "asc" } }),
      tx.enrollmentGroup.groupBy({ by: ["groupId"], where: { organizationId: ctx.organizationId }, _count: { _all: true } }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true, name: true } }),
    ]);
    return {
      annees,
      annee,
      groupes,
      programmes,
      effectifs: new Map(effectifs.map((e) => [e.groupId, e._count._all])),
      deps: new Map(deps.map((x) => [x.id, x.name])),
    };
  });
  if (!d.annee) return <EmptyState title="Aucune année" description="Ouvrez d’abord une année dans « Années et périodes »." />;
  const ordonnes: typeof d.groupes = [];
  const profondeur = new Map<string, number>();
  const visiter = (parentId: string | null, niveau: number) => {
    for (const g of d.groupes.filter((x) => x.parentId === parentId).sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }))) {
      ordonnes.push(g);
      profondeur.set(g.id, niveau);
      visiter(g.id, niveau + 1);
    }
  };
  visiter(null, 0);
  const parents = d.groupes.filter((g) => g.kind !== "TP").map((g) => ({ id: g.id, label: `${g.name} (${libellesKind[g.kind]}, ${g.program.code})` }));
  return (
    <div className="flex flex-col gap-8">
      <SelecteurAnnee action="/administration/groupes" annees={d.annees} courante={d.annee.id} />
      <section aria-labelledby="arbre" className="flex flex-col gap-3">
        <h2 id="arbre" className="text-lg font-semibold">
          Promotions, TD et TP de l’année {d.annee.label}
        </h2>
        <Tableau
          legende="Groupes hiérarchiques"
          lignes={ordonnes}
          vide={<EmptyState title="Aucun groupe pour cette année" description="Créez une promotion, puis ses groupes de TD et de TP." headingLevel={3} />}
          colonnes={[
            { id: "n", titre: "Groupe", entete: true, cellule: (g) => <span style={{ paddingLeft: `${(profondeur.get(g.id) ?? 0) * 1.5}rem` }}>{g.name}</span> },
            { id: "k", titre: "Type", cellule: (g) => libellesKind[g.kind] },
            { id: "p", titre: "Parcours", cellule: (g) => `${g.program.code} – ${g.program.name}` },
            { id: "dep", titre: "Département", cellule: (g) => d.deps.get(g.departmentId) ?? "Inconnu" },
            { id: "cap", titre: "Effectif cible", alignDroite: true, cellule: (g) => g.capacity ?? "Non défini" },
            { id: "ins", titre: "Inscrits", alignDroite: true, cellule: (g) => d.effectifs.get(g.id) ?? 0 },
            {
              id: "a",
              titre: "Action",
              cellule: (g) => (
                <div className="flex flex-wrap gap-2">
                <DialogueModifier ariaLabel={`Modifier le groupe ${g.name}`} title={`Modifier « ${g.name} »`} description="Le type et le groupe parent ne changent pas : ils structurent l’arbre." action={modifierGroupe}>
                  <input type="hidden" name="id" value={g.id} />
                  <TextField label="Nom" name="nom" isRequired defaultValue={g.name} />
                  <TextField label="Effectif cible" name="capacite" type="number" inputMode="numeric" defaultValue={g.capacity?.toString() ?? ""} />
                </DialogueModifier>
                <ActionConfirmee
                  label="Supprimer"
                  ariaLabel={`Supprimer le groupe ${g.name}`}
                  title={`Supprimer le groupe « ${g.name} » ?`}
                  description="Un groupe qui contient des inscrits, des sous-groupes ou des séances ne peut pas être supprimé."
                  confirmLabel="Supprimer"
                  action={supprimerGroupe.bind(null, g.id)}
                />
                </div>
              ),
            },
          ]}
        />
      </section>
      <Card title="Créer un groupe">
        <FormAction action={creerGroupe} submitLabel="Créer le groupe">
          <input type="hidden" name="anneeId" value={d.annee.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" name="kind" isRequired options={Object.entries(libellesKind).map(([id, label]) => ({ id, label }))} />
            <Select label="Parcours" name="programId" isRequired options={d.programmes.map((x) => ({ id: x.id, label: `${x.code} – ${x.name}` }))} />
            <Select
              label="Groupe parent"
              name="parentId"
              defaultSelectedKey="aucun"
              description="Obligatoire pour un TD (une promotion) et un TP (un groupe de TD)."
              options={[{ id: "aucun", label: "Aucun (promotion)" }, ...parents]}
            />
            <TextField label="Nom" name="nom" isRequired />
            <TextField label="Effectif cible" name="capacite" type="number" inputMode="numeric" />
          </div>
        </FormAction>
      </Card>
    </div>
  );
}
