import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarX } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { BoutonsReservation } from "@/features/salles/BoutonsReservation";
import { SallesNav } from "@/features/salles/SallesNav";
import { annulerReservation, annulerSerie, modifierReservation, refuserReservation, validerReservation, validerSerie } from "@/features/salles/actions";
import { chargerReservations, type ReservationVue } from "@/features/salles/data";
import { libellesStatutReservation, tonsStatutReservation } from "@/features/salles/libelles";
import { estRoleDepartement, peutValider } from "@/features/salles/regles";
import { dateParis, formaterJour, formaterPlage, heureParis } from "@/features/salles/temps";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { EmptyState, LinkButton, PageHeader, StatusBadge, Tab, TabList, TabPanel, Tabs } from "@/ui";

export const metadata: Metadata = { title: "Réservations de salles" };

export default function Page() {
  assertModuleEnabled("salles");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Réservations de salles"
        description="Vos réservations, et la file de validation pour les gestionnaires."
        breadcrumbs={[
          { label: "Ma journée", href: "/" },
          { label: "Salles", href: "/salles" },
          { label: "Réservations", href: "/salles/reservations" },
        ]}
      />
      <SallesNav courant="/salles/reservations" />
      <Suspense fallback={<Chargement label="Chargement des réservations" />}>
        <Reservations />
      </Suspense>
    </div>
  );
}

async function Reservations() {
  const ctx = await getContext();
  if (!getModule("salles").roles.includes(ctx.role)) return <AccesRefuse />;
  const [miennes, aValider] = await Promise.all([
    chargerReservations(ctx, "miennes"),
    peutValider(ctx.role) ? chargerReservations(ctx, "a-valider") : Promise.resolve([] as ReservationVue[]),
  ]);
  const maintenant = new Date();
  const aVenir = miennes.filter((r) => r.statut === "CONFIRMEE" && r.fin > maintenant);
  const attente = miennes.filter((r) => r.statut === "DEMANDEE");
  const passees = miennes.filter((r) => !aVenir.includes(r) && !attente.includes(r));

  const colonnes = (actions: boolean, motif = false) => [
    { id: "date", titre: "Créneau", entete: true, cellule: (r: ReservationVue) => (
        <>
          {formaterJour(r.debut)}
          <span className="block text-sm text-fg-muted">{formaterPlage(r.debut, r.fin)}</span>
        </>
      ) },
    { id: "salle", titre: "Salle et objet", cellule: (r: ReservationVue) => (
        <span className="block max-w-[15rem]">
          {r.salle}
          <span className="block text-sm text-fg-muted">{r.objet}</span>
          <span className="block text-sm text-fg-muted">Effectif : {r.effectif ?? "non précisé"}</span>
        </span>
      ) },
    { id: "serie", titre: "Série", cellule: (r: ReservationVue) => (r.serieId ? `Hebdomadaire, ${r.serieRestantes} à venir` : "Ponctuelle") },
    {
      id: "statut",
      titre: "Statut",
      cellule: (r: ReservationVue) => <StatusBadge tone={tonsStatutReservation[r.statut] ?? "neutral"}>{libellesStatutReservation[r.statut] ?? r.statut}</StatusBadge>,
    },
    ...(motif
      ? [
          { id: "motif", titre: "Motif", cellule: (r: ReservationVue) => (r.motif ? `${r.motif}${r.decideur ? ` (${r.decideur})` : ""}` : "Aucun") },
        ]
      : []),
    ...(actions
      ? [
          {
            id: "actions",
            titre: "Actions",
            cellule: (r: ReservationVue) =>
              (r.statut === "DEMANDEE" || r.statut === "CONFIRMEE") && r.fin > maintenant ? (
                <BoutonsReservation
                  salle={r.salle}
                  objet={r.objet}
                  modifier={{ action: modifierReservation.bind(null, r.id), date: dateParis(r.debut), debut: heureParis(r.debut), fin: heureParis(r.fin), effectif: r.effectif }}
                  annuler={annulerReservation.bind(null, r.id)}
                  annulerSerie={r.serieId && r.serieRestantes > 1 ? annulerSerie.bind(null, r.serieId) : undefined}
                />
              ) : null,
          },
        ]
      : []),
  ];

  const vide = (
    <EmptyState
      icon={CalendarX}
      title="Aucune réservation dans cette liste"
      description="Cherchez une salle libre pour en créer une."
      headingLevel={3}
      action={<LinkButton href="/salles/libres">Chercher une salle</LinkButton>}
    />
  );

  return (
    <>
      {peutValider(ctx.role) ? (
        <section aria-labelledby="validation" className="flex flex-col gap-3">
          <h2 id="validation" className="text-lg font-semibold">
            File de validation ({aValider.length})
          </h2>
          <p className="max-w-3xl text-fg-muted">
            Triée par priorité du département du demandeur sur la salle, puis par date.
            {estRoleDepartement(ctx.role) ? " Vous ne voyez que les salles de votre département." : ""}
          </p>
          <Tableau
            legende="Demandes de réservation à traiter"
            lignes={aValider}
            vide={<EmptyState title="Aucune demande à traiter" description="Les nouvelles demandes apparaîtront ici." headingLevel={3} />}
            colonnes={[
              {
                id: "date",
                titre: "Créneau",
                entete: true,
                cellule: (r) => (
                  <>
                    {formaterJour(r.debut)}
                    <span className="block text-sm text-fg-muted">{formaterPlage(r.debut, r.fin)}</span>
                  </>
                ),
              },
              {
                id: "salle",
                titre: "Salle et objet",
                cellule: (r) => (
                  <span className="block max-w-[14rem]">
                    {r.salle}
                    <span className="block text-sm text-fg-muted">{r.objet}</span>
                    <span className="block text-sm text-fg-muted">Effectif : {r.effectif ?? "non précisé"}</span>
                  </span>
                ),
              },
              {
                id: "dem",
                titre: "Demandeur",
                cellule: (r) => (
                  <>
                    {r.demandeur}
                    <span className="block text-sm text-fg-muted">Priorité {r.priorite}</span>
                  </>
                ),
              },
              {
                id: "conflit",
                titre: "Conflit",
                cellule: (r) => (r.conflit ? <span className="block max-w-[11rem]"><StatusBadge tone="danger">{`Conflit : ${r.conflit}`}</StatusBadge></span> : "Aucun conflit"),
              },
              {
                id: "actions",
                titre: "Décision",
                cellule: (r) => (
                  <BoutonsReservation
                    salle={r.salle}
                    objet={r.objet}
                    valider={validerReservation.bind(null, r.id)}
                    validerSerie={r.serieId && r.serieRestantes > 1 ? validerSerie.bind(null, r.serieId) : undefined}
                    refuser={refuserReservation.bind(null, r.id)}
                  />
                ),
              },
            ]}
          />
        </section>
      ) : null}

      <section aria-labelledby="mes" className="flex flex-col gap-3">
        <h2 id="mes" className="text-lg font-semibold">
          Mes réservations
        </h2>
        <Tabs>
          <TabList aria-label="Mes réservations par état">
            <Tab id="avenir">À venir ({aVenir.length})</Tab>
            <Tab id="attente">En attente ({attente.length})</Tab>
            <Tab id="passees">Passées et closes ({passees.length})</Tab>
          </TabList>
          <TabPanel id="avenir">
            <Tableau legende="Réservations à venir" lignes={aVenir} colonnes={colonnes(true)} vide={vide} />
          </TabPanel>
          <TabPanel id="attente">
            <Tableau legende="Réservations en attente" lignes={attente} colonnes={colonnes(true)} vide={vide} />
          </TabPanel>
          <TabPanel id="passees">
            <Tableau legende="Réservations passées, refusées ou annulées" lignes={passees} colonnes={colonnes(false, true)} vide={vide} />
          </TabPanel>
        </Tabs>
      </section>
    </>
  );
}
