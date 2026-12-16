import { libelleEquipement, libellesType } from "@/features/salles/libelles";
import { inTenant, type ServerContext } from "@/server/context";
import { Button, Card, Dialog, DialogTrigger, StatusBadge } from "@/ui";
import { basculerSalle } from "../actions";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { Tableau } from "../commun/Tableau";
import { departementImpose } from "../droits";
import { FormulaireSalle } from "./FormulaireSalle";

export async function ContenuSalles(ctx: ServerContext) {
  const imposee = departementImpose(ctx.role, ctx.scopeId);
  const { salles, deps } = await inTenant(ctx, async (tx) => {
    const [salles, deps] = await Promise.all([
      tx.room.findMany({
        where: { organizationId: ctx.organizationId, ...(imposee ? { departments: { some: { departmentId: imposee } } } : {}) },
        include: { departments: true },
        orderBy: { code: "asc" },
      }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT", active: true }, select: { id: true, name: true } }),
    ]);
    return { salles, deps };
  });
  const nom = new Map(deps.map((d) => [d.id, d.name]));
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          Salles de l’établissement
        </h2>
        <Tableau
          legende="Salles et partage entre départements"
          lignes={salles}
          colonnes={[
            { id: "c", titre: "Salle", entete: true, cellule: (s) => `${s.code} – ${s.name}` },
            { id: "t", titre: "Type", cellule: (s) => libellesType[s.type] ?? s.type },
            { id: "cap", titre: "Places", alignDroite: true, cellule: (s) => s.capacity },
            { id: "eq", titre: "Équipements", cellule: (s) => (s.equipment.length ? s.equipment.map(libelleEquipement).join(", ") : "Aucun") },
            {
              id: "pmr",
              titre: "Accessibilité",
              cellule: (s) => (s.accessiblePmr ? <StatusBadge tone="success">Accessible PMR</StatusBadge> : <StatusBadge tone="warning">Non accessible PMR</StatusBadge>),
            },
            {
              id: "d",
              titre: "Départements",
              cellule: (s) => s.departments.map((l) => `${nom.get(l.departmentId) ?? "Inconnu"}${l.owner ? " (propriétaire)" : ""}`).join(", ") || "Aucun",
            },
            { id: "e", titre: "État", cellule: (s) => (s.active ? <StatusBadge tone="success">Active</StatusBadge> : <StatusBadge tone="neutral">Archivée</StatusBadge>) },
            {
              id: "a",
              titre: "Actions",
              cellule: (s) => (
                <div className="flex flex-wrap gap-2">
                  <DialogTrigger>
                    <Button variant="secondary" aria-label={`Modifier la salle ${s.code}`}>
                      Modifier
                    </Button>
                    <Dialog title={`Modifier la salle ${s.code}`} size="lg">
                      <FormulaireSalle
                        imposee={imposee !== null}
                        departements={deps}
                        salle={{
                          id: s.id,
                          code: s.code,
                          nom: s.name,
                          batiment: s.building,
                          capacite: s.capacity,
                          type: s.type,
                          equipements: s.equipment,
                          pmr: s.accessiblePmr,
                          proprietaire: s.departments.find((l) => l.owner)?.departmentId ?? null,
                          partages: s.departments.map((l) => l.departmentId),
                        }}
                      />
                    </Dialog>
                  </DialogTrigger>
                  {s.active ? (
                    <ActionConfirmee
                      label="Archiver"
                      ariaLabel={`Archiver la salle ${s.code}`}
                      title={`Archiver la salle ${s.code} ?`}
                      description="Elle n’apparaîtra plus dans les salles libres, mais reste visible dans l’historique des séances."
                      confirmLabel="Archiver"
                      action={basculerSalle.bind(null, s.id, false)}
                    />
                  ) : (
                    <ActionConfirmee
                      label="Réactiver"
                      ariaLabel={`Réactiver la salle ${s.code}`}
                      title={`Réactiver la salle ${s.code} ?`}
                      description="Elle redevient réservable."
                      confirmLabel="Réactiver"
                      destructive={false}
                      action={basculerSalle.bind(null, s.id, true)}
                    />
                  )}
                </div>
              ),
            },
          ]}
        />
      </section>
      <Card title="Ajouter une salle">
        <FormulaireSalle imposee={imposee !== null} departements={deps} />
      </Card>
    </div>
  );
}
