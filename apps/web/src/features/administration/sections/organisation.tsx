import { inTenant, type ServerContext } from "@/server/context";
import { Card, Select, StatusBadge, TextField } from "@/ui";
import { archiverNoeud, basculerModule, creerNoeud, modifierNoeud } from "../actions";
import { DialogueModifier } from "../commun/DialogueModifier";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import {
  chaineVersRacine,
  dependancesModule,
  dependantsActifs,
  etatModule,
  libellesModule,
  modulesOrdonnes,
  type EntreeModule,
} from "../modules-etat";
import { libellesNiveau } from "./commun";

export async function ContenuOrganisation(ctx: ServerContext) {
  const { noeuds, entrees, comptes } = await inTenant(ctx, async (tx) => {
    const [noeuds, entrees, adhesions] = await Promise.all([
      tx.organization.findMany({ where: { organizationId: ctx.organizationId }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
      tx.organizationModule.findMany({ where: { organizationId: ctx.organizationId }, select: { scopeId: true, module: true, enabled: true } }),
      tx.membership.groupBy({ by: ["scopeId"], where: { organizationId: ctx.organizationId }, _count: { _all: true } }),
    ]);
    return { noeuds, entrees: entrees as EntreeModule[], comptes: new Map(adhesions.map((a) => [a.scopeId, a._count._all])) };
  });
  const parents = new Map(noeuds.map((n) => [n.id, n.parentId]));
  const nom = new Map(noeuds.map((n) => [n.id, n.name]));
  // Ordre d'arbre : parents avant enfants.
  const ordonnes: (typeof noeuds)[number][] = [];
  const visiter = (parentId: string | null) => {
    for (const n of noeuds.filter((x) => x.parentId === parentId && x.id !== parentId)) {
      ordonnes.push(n);
      visiter(n.id);
    }
  };
  visiter(null);
  const niveau = (id: string) => chaineVersRacine(id, parents).length - 1;
  const parentsPossibles = noeuds.filter((n) => n.kind !== "DEPARTEMENT" && n.active).map((n) => ({ id: n.id, label: `${n.name} (${libellesNiveau[n.kind]})` }));

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="arbre" className="flex flex-col gap-3">
        <h2 id="arbre" className="text-lg font-semibold">
          Arbre de l’établissement
        </h2>
        <Tableau
          legende="Établissement, composantes et départements"
          lignes={ordonnes}
          colonnes={[
            {
              id: "nom",
              titre: "Nom",
              entete: true,
              cellule: (n) => (
                <span style={{ paddingLeft: `${niveau(n.id) * 1.5}rem` }}>
                  {n.name} <span className="text-fg-muted">({n.code})</span>
                </span>
              ),
            },
            { id: "niveau", titre: "Niveau", cellule: (n) => libellesNiveau[n.kind] },
            { id: "membres", titre: "Rattachements", alignDroite: true, cellule: (n) => comptes.get(n.id) ?? 0 },
            { id: "etat", titre: "État", cellule: (n) => (n.active ? <StatusBadge tone="success">Actif</StatusBadge> : <StatusBadge tone="neutral">Archivé</StatusBadge>) },
            {
              id: "act",
              titre: "Action",
              cellule: (n) => (
                <div className="flex flex-wrap gap-2">
                  <DialogueModifier ariaLabel={`Modifier ${n.name}`} title={`Modifier « ${n.name} »`} description="Le nom s’affiche partout ; le code identifie le nœud dans les imports." action={modifierNoeud}>
                    <input type="hidden" name="id" value={n.id} />
                    <TextField label="Nom" name="nom" isRequired defaultValue={n.name} />
                    <TextField label="Code" name="code" isRequired defaultValue={n.code} description="2 à 20 caractères : lettres, chiffres, tirets. Unique." />
                  </DialogueModifier>
                  {n.kind === "ETABLISSEMENT" ? null : n.active ? (
                  <ActionConfirmee
                    label="Archiver"
                    ariaLabel={`Archiver ${n.name}`}
                    title={`Archiver « ${n.name} » ?`}
                    description="Le nœud n’apparaîtra plus dans les choix, mais ses données sont conservées. Vous pourrez le réactiver."
                    confirmLabel="Archiver"
                    action={archiverNoeud.bind(null, n.id, false)}
                  />
                ) : (
                  <ActionConfirmee
                    label="Réactiver"
                    ariaLabel={`Réactiver ${n.name}`}
                    title={`Réactiver « ${n.name} » ?`}
                    description="Le nœud réapparaîtra dans les choix."
                    confirmLabel="Réactiver"
                    destructive={false}
                    action={archiverNoeud.bind(null, n.id, true)}
                  />
                  )}
                </div>
              ),
            },
          ]}
        />
        <Card title="Ajouter une composante ou un département" headingLevel={3}>
          <FormAction action={creerNoeud} submitLabel="Créer le nœud">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Niveau"
                name="kind"
                isRequired
                options={[
                  { id: "COMPOSANTE", label: "Composante (rattachée à l’établissement)" },
                  { id: "DEPARTEMENT", label: "Département (rattaché à une composante)" },
                ]}
              />
              <Select label="Parent" name="parentId" isRequired options={parentsPossibles} />
              <TextField label="Code" name="code" isRequired description="2 à 20 caractères : lettres, chiffres, tirets. Unique." />
              <TextField label="Nom" name="nom" isRequired />
            </div>
          </FormAction>
        </Card>
      </section>

      <section aria-labelledby="modules" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="modules" className="text-lg font-semibold">
            Modules par nœud
          </h2>
          <p className="max-w-3xl text-fg-muted">
            Un module activé sur un nœud vaut pour ses descendants, sauf décision contraire sur un sous-niveau. Désactiver un module ne supprime aucune donnée.
            Cet écran affiche l’état enregistré en base ; la navigation lit encore le registre statique de l’application.
          </p>
        </div>
        {ordonnes
          .filter((n) => n.active)
          .map((n) => {
            const chaine = chaineVersRacine(n.id, parents);
            const lignes = modulesOrdonnes.map((m) => ({ id: m, ...etatModule(chaine, m, entrees) }));
            return (
              <Card key={n.id} title={`${n.name} (${libellesNiveau[n.kind]})`} headingLevel={3}>
                <Tableau
                  legende={`Modules de ${n.name}`}
                  lignes={lignes}
                  colonnes={[
                    { id: "m", titre: "Module", entete: true, cellule: (l) => libellesModule[l.id] },
                    {
                      id: "e",
                      titre: "État",
                      cellule: (l) => (
                        <span className="flex flex-wrap items-center gap-2">
                          {l.actif ? <StatusBadge tone="success">Activé</StatusBadge> : <StatusBadge tone="neutral">Désactivé</StatusBadge>}
                          <span className="text-sm text-fg-muted">
                            {l.definiPar === null ? "Aucune décision enregistrée" : l.herite ? `Hérité de ${nom.get(l.definiPar)}` : "Défini ici"}
                          </span>
                        </span>
                      ),
                    },
                    {
                      id: "d",
                      titre: "Nécessite",
                      cellule: (l) => (dependancesModule[l.id].length ? dependancesModule[l.id].map((d) => libellesModule[d]).join(", ") : "Aucun module"),
                    },
                    {
                      id: "a",
                      titre: "Action",
                      cellule: (l) => {
                        if (l.actif) {
                          const dep = dependantsActifs(chaine, l.id, entrees);
                          return (
                            <ActionConfirmee
                              label="Désactiver"
                              ariaLabel={`Désactiver le module ${libellesModule[l.id]} pour ${n.name}`}
                              title={`Désactiver « ${libellesModule[l.id]} » pour ${n.name} ?`}
                              description={`Les liens vers ce module disparaîtront pour ce nœud et ses sous-niveaux ; les données sont conservées.${dep.length ? ` Attention, ces modules en dépendent : ${dep.map((d) => libellesModule[d]).join(", ")}.` : ""}`}
                              confirmLabel="Désactiver"
                              action={basculerModule.bind(null, n.id, l.id, false)}
                            />
                          );
                        }
                        return (
                          <ActionConfirmee
                            label="Activer"
                            ariaLabel={`Activer le module ${libellesModule[l.id]} pour ${n.name}`}
                            title={`Activer « ${libellesModule[l.id]} » pour ${n.name} ?`}
                            description="Le module devient disponible pour ce nœud et ses sous-niveaux."
                            confirmLabel="Activer"
                            destructive={false}
                            action={basculerModule.bind(null, n.id, l.id, true)}
                          />
                        );
                      },
                    },
                  ]}
                />
              </Card>
            );
          })}
      </section>
    </div>
  );
}
