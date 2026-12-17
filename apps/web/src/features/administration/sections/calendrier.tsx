import { inTenant, type ServerContext } from "@/server/context";
import { Card, EmptyState, Select, StatusBadge, TextField } from "@/ui";
import { ajouterPeriode, modifierPeriode, supprimerPeriode } from "../actions";
import { DialogueModifier } from "../commun/DialogueModifier";
import { semaineCivile, semaineFormation, libellesTypePeriode } from "../calendrier";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { departementImpose } from "../droits";
import { un, type Recherche } from "../PageAdmin";
import { formatDateCourte, SelecteurAnnee } from "./commun";

const tonType: Record<string, "neutral" | "info" | "warning" | "danger"> = { FERIE: "info", VACANCES: "neutral", FERMETURE: "danger", EXAMEN: "warning", SEMAINE_ENTREPRISE: "info", AUTRE: "neutral" };

export async function ContenuCalendrier(ctx: ServerContext, p: Recherche) {
  const imposee = departementImpose(ctx.role, ctx.scopeId);
  const d = await inTenant(ctx, async (tx) => {
    const annees = await tx.academicYear.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { startsOn: "desc" } });
    const annee = annees.find((a) => a.id === un(p.annee)) ?? annees.find((a) => a.current) ?? annees[0];
    if (!annee) return { annees, annee: undefined, evenements: [], noeuds: [], groupes: [] };
    const [evenements, noeuds, groupes] = await Promise.all([
      tx.calendarEvent.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: annee.id, ...(imposee ? { OR: [{ scopeId: null }, { scopeId: imposee }] } : {}) },
        include: { group: { select: { name: true } } },
        orderBy: { startsOn: "asc" },
      }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, active: true }, select: { id: true, name: true, kind: true } }),
      tx.group.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: annee.id, kind: "PROMOTION", ...(imposee ? { departmentId: imposee } : {}) },
        select: { id: true, name: true },
      }),
    ]);
    return { annees, annee, evenements, noeuds, groupes };
  });
  if (!d.annee) return <EmptyState title="Aucune année" description="Ouvrez d’abord une année dans « Années et périodes »." />;
  const annee = d.annee;
  const nomNoeud = new Map(d.noeuds.map((n) => [n.id, n.name]));
  return (
    <div className="flex flex-col gap-8">
      <SelecteurAnnee action="/administration/calendrier" annees={d.annees} courante={annee.id} />
      {imposee ? (
        <p className="text-fg-muted">
          Vous gérez le calendrier de votre département ({nomNoeud.get(imposee) ?? "département"}) ; les périodes de l’établissement sont en lecture seule.
        </p>
      ) : null}
      <section aria-labelledby="periodes" className="flex flex-col gap-3">
        <h2 id="periodes" className="text-lg font-semibold">
          Périodes de l’année {annee.label}
        </h2>
        <Tableau
          legende={`Calendrier de l’année ${annee.label}`}
          lignes={d.evenements}
          vide={<EmptyState title="Aucune période" description="Ajoutez les jours fériés, vacances, fermetures et semaines en entreprise." headingLevel={3} />}
          colonnes={[
            { id: "t", titre: "Intitulé", entete: true, cellule: (e) => e.title },
            { id: "k", titre: "Type", cellule: (e) => <StatusBadge tone={tonType[e.kind] ?? "neutral"}>{libellesTypePeriode[e.kind] ?? e.kind}</StatusBadge> },
            {
              id: "d",
              titre: "Dates",
              cellule: (e) => (e.startsOn.getTime() === e.endsOn.getTime() ? formatDateCourte(e.startsOn) : `Du ${formatDateCourte(e.startsOn)} au ${formatDateCourte(e.endsOn)}`),
            },
            {
              id: "s",
              titre: "Semaines",
              cellule: (e) => {
                const a = semaineCivile(e.startsOn);
                const b = semaineCivile(e.endsOn);
                const f = semaineFormation(e.startsOn, annee.startsOn);
                const g = semaineFormation(e.endsOn, annee.startsOn);
                return `Civile ${a === b ? a : `${a} à ${b}`} ; formation ${f === g ? f : `${f} à ${g}`}`;
              },
            },
            { id: "p", titre: "Portée", cellule: (e) => (e.scopeId ? (nomNoeud.get(e.scopeId) ?? "Nœud archivé") : "Tout l’établissement") },
            { id: "g", titre: "Groupe (alternance)", cellule: (e) => e.group?.name ?? "Aucun" },
            {
              id: "a",
              titre: "Action",
              cellule: (e) =>
                imposee && e.scopeId !== imposee ? null : (
                  <div className="flex flex-wrap gap-2">
                  <DialogueModifier ariaLabel={`Modifier la période ${e.title}`} title={`Modifier « ${e.title} »`} action={modifierPeriode}>
                    <input type="hidden" name="id" value={e.id} />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Select label="Type" name="kind" isRequired defaultSelectedKey={e.kind} options={Object.entries(libellesTypePeriode).map(([id, label]) => ({ id, label }))} />
                      <TextField label="Intitulé" name="titre" isRequired defaultValue={e.title} />
                      <TextField label="Début" name="debut" type="date" isRequired defaultValue={e.startsOn.toISOString().slice(0, 10)} />
                      <TextField label="Fin" name="fin" type="date" isRequired defaultValue={e.endsOn.toISOString().slice(0, 10)} />
                    </div>
                  </DialogueModifier>
                  <ActionConfirmee
                    label="Supprimer"
                    ariaLabel={`Supprimer la période ${e.title}`}
                    title={`Supprimer « ${e.title} » ?`}
                    description="La période disparaît du calendrier. Les séances déjà placées ne sont pas modifiées."
                    confirmLabel="Supprimer"
                    action={supprimerPeriode.bind(null, e.id)}
                  />
                  </div>
                ),
            },
          ]}
        />
      </section>
      <Card title="Ajouter une période">
        <FormAction action={ajouterPeriode} submitLabel="Ajouter la période">
          <input type="hidden" name="anneeId" value={annee.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" name="kind" isRequired options={Object.entries(libellesTypePeriode).map(([id, label]) => ({ id, label }))} />
            <TextField label="Intitulé" name="titre" isRequired />
            <TextField label="Début" name="debut" type="date" isRequired description={`Dans l’année : du ${formatDateCourte(annee.startsOn)} au ${formatDateCourte(annee.endsOn)}.`} />
            <TextField label="Fin" name="fin" type="date" isRequired />
            {imposee ? null : (
              <Select
                label="Portée"
                name="scopeId"
                defaultSelectedKey="tous"
                options={[{ id: "tous", label: "Tout l’établissement" }, ...d.noeuds.filter((n) => n.kind !== "ETABLISSEMENT").map((n) => ({ id: n.id, label: n.name }))]}
              />
            )}
            <Select
              label="Groupe concerné (semaine en entreprise)"
              name="groupeId"
              defaultSelectedKey="aucun"
              description="Pour les semaines d’alternance d’une promotion."
              options={[{ id: "aucun", label: "Aucun, tous les groupes" }, ...d.groupes.map((g) => ({ id: g.id, label: g.name }))]}
            />
          </div>
        </FormAction>
      </Card>
    </div>
  );
}
