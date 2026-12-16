import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarX } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { BoutonsReservation } from "@/features/salles/BoutonsReservation";
import { SallesNav } from "@/features/salles/SallesNav";
import { annulerReservation, refuserReservation, validerReservation } from "@/features/salles/actions";
import { chargerReservations, type ReservationVue } from "@/features/salles/data";
import { libellesStatutReservation, tonsStatutReservation } from "@/features/salles/libelles";
import { peutValider } from "@/features/salles/regles";
import { formaterJour, formaterPlage } from "@/features/salles/temps";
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

  const colonnes = (actions: boolean) => [
    { id: "date", titre: "Date et heure", entete: true, cellule: (r: ReservationVue) => `${formaterJour(r.debut)}, ${formaterPlage(r.debut, r.fin)}` },
    { id: "salle", titre: "Salle", cellule: (r: ReservationVue) => r.salle },
    { id: "objet", titre: "Objet", cellule: (r: ReservationVue) => r.objet },
    {
      id: "statut",
      titre: "Statut",
      cellule: (r: ReservationVue) => <StatusBadge tone={tonsStatutReservation[r.statut] ?? "neutral"}>{libellesStatutReservation[r.statut] ?? r.statut}</StatusBadge>,
    },
    ...(actions
      ? [
          {
            id: "actions",
            titre: "Actions",
            cellule: (r: ReservationVue) =>
              (r.statut === "DEMANDEE" || r.statut === "CONFIRMEE") && r.fin > maintenant ? (
                <BoutonsReservation salle={r.salle} objet={r.objet} annuler={annulerReservation.bind(null, r.id)} />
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
          <Tableau
            legende="Demandes de réservation à traiter"
            lignes={aValider}
            vide={<EmptyState title="Aucune demande à traiter" description="Les nouvelles demandes apparaîtront ici." headingLevel={3} />}
            colonnes={[
              { id: "date", titre: "Date et heure", entete: true, cellule: (r) => `${formaterJour(r.debut)}, ${formaterPlage(r.debut, r.fin)}` },
              { id: "salle", titre: "Salle", cellule: (r) => r.salle },
              { id: "objet", titre: "Objet", cellule: (r) => r.objet },
              { id: "dem", titre: "Demandeur", cellule: (r) => r.demandeur },
              {
                id: "actions",
                titre: "Décision",
                cellule: (r) => (
                  <BoutonsReservation salle={r.salle} objet={r.objet} valider={validerReservation.bind(null, r.id)} refuser={refuserReservation.bind(null, r.id)} />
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
            <Tableau legende="Réservations passées, refusées ou annulées" lignes={passees} colonnes={colonnes(false)} vide={vide} />
          </TabPanel>
        </Tabs>
      </section>
    </>
  );
}
