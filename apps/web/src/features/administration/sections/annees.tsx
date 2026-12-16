import { inTenant, type ServerContext } from "@/server/context";
import { Card, Checkbox, EmptyState, Select, StatusBadge, TextField } from "@/ui";
import { modifierAnnee, ouvrirAnnee } from "../actions";
import { DialogueModifier } from "../commun/DialogueModifier";
import { FormAction } from "../commun/FormAction";
import { Tableau } from "../commun/Tableau";
import { formatDate } from "./commun";

export async function ContenuAnnees(ctx: ServerContext) {
  const o = ctx.organizationId;
  const annees = await inTenant(ctx, async (tx) => {
    const liste = await tx.academicYear.findMany({
      where: { organizationId: o },
      orderBy: { startsOn: "desc" },
      include: { periods: { orderBy: { number: "asc" } }, _count: { select: { calendarEvents: true, groups: true, courses: true, enrollments: true } } },
    });
    return liste;
  });
  const courante = annees.find((a) => a.current) ?? annees[0];
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          Années universitaires et périodes
        </h2>
        <Tableau
          legende="Années universitaires"
          lignes={annees}
          vide={<EmptyState title="Aucune année" description="Créez la première année avec l’assistant ci-dessous une fois une année source disponible." headingLevel={3} />}
          colonnes={[
            { id: "l", titre: "Année", entete: true, cellule: (a) => a.label },
            { id: "d", titre: "Dates", cellule: (a) => `Du ${formatDate(a.startsOn)} au ${formatDate(a.endsOn)}` },
            {
              id: "p",
              titre: "Périodes",
              cellule: (a) => (a.periods.length ? a.periods.map((p) => `${p.code} (${formatDate(p.startsOn)} au ${formatDate(p.endsOn)})`).join(" ; ") : "Aucune"),
            },
            { id: "c", titre: "Contenu", cellule: (a) => `${a._count.calendarEvents} événements, ${a._count.groups} groupes, ${a._count.courses} matières, ${a._count.enrollments} inscriptions` },
            { id: "e", titre: "État", cellule: (a) => (a.current ? <StatusBadge tone="success">Année en cours</StatusBadge> : <StatusBadge tone="neutral">Autre année</StatusBadge>) },
            {
              id: "a",
              titre: "Action",
              cellule: (a) => (
                <DialogueModifier ariaLabel={`Modifier l’année ${a.label}`} title={`Modifier l’année ${a.label}`} description="Les dates doivent contenir toutes les périodes du calendrier de l’année." action={modifierAnnee}>
                  <input type="hidden" name="id" value={a.id} />
                  <TextField label="Libellé" name="label" isRequired defaultValue={a.label} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Début" name="debut" type="date" isRequired defaultValue={a.startsOn.toISOString().slice(0, 10)} />
                    <TextField label="Fin" name="fin" type="date" isRequired defaultValue={a.endsOn.toISOString().slice(0, 10)} />
                  </div>
                  <Checkbox name="courante" defaultSelected={a.current} description="Une seule année est en cours : cocher celle-ci retire l’état aux autres.">
                    Année en cours
                  </Checkbox>
                </DialogueModifier>
              ),
            },
          ]}
        />
      </section>

      <section aria-labelledby="assistant" className="flex flex-col gap-3">
        <h2 id="assistant" className="text-lg font-semibold">
          Ouvrir une nouvelle année par duplication
        </h2>
        {annees.length === 0 ? null : (
          <Card>
            <p className="max-w-3xl text-fg-muted">
              L’année source n’est jamais modifiée. Les étudiants, inscriptions, affectations d’intervenants et séances ne sont pas dupliqués : seules les structures le sont. Le rapport liste tout élément non dupliqué.
            </p>
            <FormAction action={ouvrirAnnee} submitLabel="Ouvrir l’année">
              <fieldset className="flex flex-col gap-4">
                <legend className="mb-1 font-medium">Étape 1 sur 3 : année source et nouvelle année</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Année source" name="sourceId" isRequired options={annees.map((a) => ({ id: a.id, label: a.label }))} defaultSelectedKey={courante?.id} />
                  <TextField label="Libellé de la nouvelle année" name="label" isRequired description="Par exemple « 2027-2028 »." />
                  <TextField label="Début" name="debut" type="date" isRequired />
                  <TextField label="Fin" name="fin" type="date" isRequired />
                </div>
              </fieldset>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-1 font-medium">Étape 2 sur 3 : éléments à dupliquer</legend>
                <Checkbox name="periodes" defaultSelected>
                  Périodes (semestres)
                </Checkbox>
                <Checkbox name="calendrier" defaultSelected description="Dates décalées d’autant d’années que l’année source ; à vérifier ensuite.">
                  Calendrier (fériés, vacances, fermetures, semaines en entreprise)
                </Checkbox>
                <Checkbox name="groupes" defaultSelected description="Promotions, TD et TP, sans les étudiants.">
                  Groupes (structure)
                </Checkbox>
                <Checkbox name="maquette" defaultSelected description="Créées en brouillon, sans intervenants ni séances. Nécessite les périodes.">
                  Maquette (matières, unités d’enseignement, coefficients)
                </Checkbox>
              </fieldset>
              <p className="text-fg-muted">Étape 3 sur 3 : le rapport s’affiche après le lancement, avec ce qui a été créé et ce qui n’a pas pu l’être.</p>
            </FormAction>
          </Card>
        )}
      </section>
    </div>
  );
}
