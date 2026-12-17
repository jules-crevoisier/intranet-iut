import { libelleEquipement, libellesBlocage, libellesModeReservation, libellesType } from "@/features/salles/libelles";
import { formaterHeure, formaterJour } from "@/features/salles/temps";
import { inTenant, type ServerContext } from "@/server/context";
import { Button, Card, Dialog, DialogTrigger, StatusBadge } from "@/ui";
import { basculerSalle, leverBlocage, supprimerTrajet } from "../actions";
import { ActionConfirmee } from "../commun/ActionConfirmee";
import { Tableau } from "../commun/Tableau";
import { departementImpose } from "../droits";
import { FormulaireSalle } from "./FormulaireSalle";
import { FormulaireBlocage, FormulaireSite, FormulaireTrajet } from "./FormulairesSalles";

export async function ContenuSalles(ctx: ServerContext) {
  const imposee = departementImpose(ctx.role, ctx.scopeId);
  const maintenant = new Date();
  const { salles, deps, sites, trajets, blocages, seances } = await inTenant(ctx, async (tx) => {
    const filtreSalle = imposee ? { departments: { some: { departmentId: imposee } } } : {};
    const [salles, deps, sites, trajets, blocages] = await Promise.all([
      tx.room.findMany({
        where: { organizationId: ctx.organizationId, ...filtreSalle },
        include: { departments: true, site: { select: { name: true } } },
        orderBy: { code: "asc" },
      }),
      tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT", active: true }, select: { id: true, name: true } }),
      tx.site.findMany({ where: { organizationId: ctx.organizationId }, include: { _count: { select: { rooms: true } } }, orderBy: { code: "asc" } }),
      tx.siteTravel.findMany({ where: { organizationId: ctx.organizationId }, include: { fromSite: { select: { name: true } }, toSite: { select: { name: true } } } }),
      // Blocages en cours, à venir ou terminés depuis moins de 30 jours.
      tx.roomBlock.findMany({
        where: { organizationId: ctx.organizationId, endsAt: { gt: new Date(maintenant.getTime() - 30 * 86400000) }, room: filtreSalle },
        include: { room: { select: { code: true, name: true } } },
        orderBy: { startsAt: "asc" },
      }),
    ]);
    const seances = blocages.length
      ? await tx.session.findMany({
          where: {
            organizationId: ctx.organizationId,
            status: "PUBLIEE",
            roomId: { in: [...new Set(blocages.map((b) => b.roomId))] },
            startsAt: { lt: new Date(Math.max(...blocages.map((b) => b.endsAt.getTime()))) },
            endsAt: { gt: new Date(Math.min(...blocages.map((b) => b.startsAt.getTime()))) },
          },
          select: { roomId: true, startsAt: true, endsAt: true },
        })
      : [];
    return { salles, deps, sites, trajets, blocages, seances };
  });
  const nom = new Map(deps.map((d) => [d.id, d.name]));
  const sitesOptions = sites.map((s) => ({ id: s.id, name: s.name }));
  const impactees = (b: (typeof blocages)[number]) => seances.filter((s) => s.roomId === b.roomId && s.startsAt < b.endsAt && s.endsAt > b.startsAt).length;
  const etatBlocage = (b: (typeof blocages)[number]) => (b.endsAt <= maintenant ? "Terminé" : b.startsAt <= maintenant ? "En cours" : "À venir");
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="liste" className="flex flex-col gap-3">
        <h2 id="liste" className="text-lg font-semibold">
          Salles de l’établissement
        </h2>
        <Tableau
          legende="Salles et règles de partage entre départements"
          lignes={salles}
          colonnes={[
            { id: "c", titre: "Salle", entete: true, cellule: (s) => `${s.code} – ${s.name}` },
            { id: "site", titre: "Site", cellule: (s) => s.site?.name ?? "Non renseigné" },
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
              titre: "Règles de partage",
              cellule: (s) =>
                s.departments.length === 0 ? (
                  "Aucun département"
                ) : (
                  <ul className="flex flex-col gap-1">
                    {s.departments.map((l) => (
                      <li key={l.id}>
                        {nom.get(l.departmentId) ?? "Inconnu"}
                        {l.owner ? " (propriétaire)" : ""} : {libellesModeReservation[l.bookingMode] ?? l.bookingMode}, priorité {l.priority}
                      </li>
                    ))}
                  </ul>
                ),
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
                        imposee={imposee}
                        departements={deps}
                        sites={sitesOptions}
                        salle={{
                          id: s.id,
                          code: s.code,
                          nom: s.name,
                          batiment: s.building,
                          siteId: s.siteId,
                          capacite: s.capacity,
                          type: s.type,
                          equipements: s.equipment,
                          pmr: s.accessiblePmr,
                          proprietaire: s.departments.find((l) => l.owner)?.departmentId ?? null,
                          partages: s.departments.map((l) => l.departmentId),
                          regles: Object.fromEntries(s.departments.map((l) => [l.departmentId, { mode: l.bookingMode, priorite: l.priority }])),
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
        <FormulaireSalle imposee={imposee} departements={deps} sites={sitesOptions} />
      </Card>

      <section aria-labelledby="blocages" className="flex flex-col gap-3">
        <h2 id="blocages" className="text-lg font-semibold">
          Blocages et indisponibilités
        </h2>
        <p className="max-w-3xl text-fg-muted">
          Une salle bloquée n’est ni réservable ni proposée dans les salles libres. À la création, les séances et réservations impactées sont listées.
        </p>
        <Tableau
          legende="Blocages de salles en cours, à venir ou récents"
          lignes={blocages}
          vide={<p className="p-6 text-center text-fg-subtle">Aucun blocage en cours ni à venir.</p>}
          colonnes={[
            { id: "s", titre: "Salle", entete: true, cellule: (b) => `${b.room.code} – ${b.room.name}` },
            { id: "k", titre: "Type", cellule: (b) => libellesBlocage[b.kind] ?? b.kind },
            { id: "p", titre: "Période", cellule: (b) => `Du ${formaterJour(b.startsAt, true)}, ${formaterHeure(b.startsAt)}, au ${formaterJour(b.endsAt, true)}, ${formaterHeure(b.endsAt)}` },
            { id: "m", titre: "Motif", cellule: (b) => b.reason },
            {
              id: "i",
              titre: "Séances impactées",
              alignDroite: true,
              cellule: (b) => (impactees(b) > 0 ? <StatusBadge tone="warning">{`${impactees(b)} séance${impactees(b) > 1 ? "s" : ""} à déplacer`}</StatusBadge> : "Aucune"),
            },
            { id: "e", titre: "État", cellule: (b) => <StatusBadge tone={b.endsAt <= maintenant ? "neutral" : b.startsAt <= maintenant ? "danger" : "warning"}>{etatBlocage(b)}</StatusBadge> },
            {
              id: "a",
              titre: "Action",
              cellule: (b) =>
                b.endsAt <= maintenant ? null : (
                  <ActionConfirmee
                    label="Lever"
                    ariaLabel={`Lever le blocage de la salle ${b.room.code} : ${b.reason}`}
                    title={`Lever le blocage de la salle ${b.room.code} ?`}
                    description="La salle redevient réservable et plaçable immédiatement."
                    confirmLabel="Lever le blocage"
                    destructive={false}
                    action={leverBlocage.bind(null, b.id)}
                  />
                ),
            },
          ]}
        />
        <Card title="Bloquer une salle" headingLevel={3}>
          <FormulaireBlocage salles={salles.filter((s) => s.active).map((s) => ({ id: s.id, code: s.code, name: s.name }))} />
        </Card>
      </section>

      <section aria-labelledby="sites" className="flex flex-col gap-3">
        <h2 id="sites" className="text-lg font-semibold">
          Sites et temps de trajet
        </h2>
        <Tableau
          legende="Sites de l’établissement"
          lignes={sites}
          vide={<p className="p-6 text-center text-fg-subtle">Aucun site déclaré.</p>}
          colonnes={[
            { id: "c", titre: "Site", entete: true, cellule: (s) => `${s.code} – ${s.name}` },
            { id: "a", titre: "Adresse", cellule: (s) => s.address ?? "Non renseignée" },
            { id: "n", titre: "Salles", alignDroite: true, cellule: (s) => s._count.rooms },
            {
              id: "m",
              titre: "Action",
              cellule: (s) =>
                imposee ? null : (
                  <DialogTrigger>
                    <Button variant="secondary" aria-label={`Modifier le site ${s.name}`}>
                      Modifier
                    </Button>
                    <Dialog title={`Modifier le site ${s.name}`}>
                      <FormulaireSite site={{ id: s.id, code: s.code, nom: s.name, adresse: s.address }} />
                    </Dialog>
                  </DialogTrigger>
                ),
            },
          ]}
        />
        <Tableau
          legende="Temps de trajet entre les sites"
          lignes={trajets}
          vide={<p className="p-6 text-center text-fg-subtle">Aucun temps de trajet renseigné entre les sites.</p>}
          colonnes={[
            { id: "p", titre: "Entre", entete: true, cellule: (v) => `${v.fromSite.name} et ${v.toSite.name}` },
            { id: "m", titre: "Temps de trajet", alignDroite: true, cellule: (v) => `${v.minutes} min` },
            {
              id: "a",
              titre: "Action",
              cellule: (v) =>
                imposee ? null : (
                  <ActionConfirmee
                    label="Supprimer"
                    ariaLabel={`Supprimer le trajet entre ${v.fromSite.name} et ${v.toSite.name}`}
                    title="Supprimer ce temps de trajet ?"
                    description="Les recherches de salles libres n’afficheront plus de temps de trajet pour ces deux sites."
                    confirmLabel="Supprimer"
                    action={supprimerTrajet.bind(null, v.id)}
                  />
                ),
            },
          ]}
        />
        {imposee ? (
          <p className="max-w-3xl text-fg-muted">Les sites et les temps de trajet sont gérés par l’administrateur de l’établissement.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Ajouter un site" headingLevel={3}>
              <FormulaireSite />
            </Card>
            <Card title="Temps de trajet entre deux sites" headingLevel={3}>
              <FormulaireTrajet sites={sitesOptions} />
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
