import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { FormulaireReservation } from "@/features/salles/FormulaireReservation";
import { SallesNav } from "@/features/salles/SallesNav";
import { libellesOrigine, type Occupation } from "@/features/salles/conflits";
import { chargerBlocagesSalle, chargerOccupations, chargerSalles } from "@/features/salles/data";
import { libelleEquipement, libellesModeReservation, libellesType } from "@/features/salles/libelles";
import { peutReserver } from "@/features/salles/regles";
import { ajouterJours, dateParis, dateValide, formaterHeure, formaterJour, formaterPlage, lundiDe, parisVersUtc } from "@/features/salles/temps";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge } from "@/ui";

export const metadata: Metadata = { title: "Fiche salle" };

type Params = Promise<{ id: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ params, searchParams }: { params: Params; searchParams: Search }) {
  assertModuleEnabled("salles");
  return (
    <Suspense fallback={<Chargement label="Chargement de la salle" />}>
      <Fiche params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const tonOrigine: Record<Occupation["origine"], "neutral" | "success" | "warning" | "danger"> = {
  cours: "neutral",
  "reservation-validee": "success",
  "reservation-attente": "warning",
  blocage: "danger",
};

async function Fiche({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ id }, p, ctx] = await Promise.all([params, searchParams, getContext()]);
  if (!getModule("salles").roles.includes(ctx.role)) return <AccesRefuse />;
  const salle = (await chargerSalles(ctx, true)).find((s) => s.id === id);
  if (!salle) notFound();

  const semaineDemandee = un(p.semaine);
  // Sans semaine demandée, on montre celle du créneau recherché (lien « Réserver » de la recherche), sinon la semaine en cours.
  const dateCreneau = un(p.date);
  const lundi = lundiDe(
    dateValide(semaineDemandee) ? semaineDemandee : dateValide(dateCreneau) ? dateCreneau : dateParis(new Date()),
  );
  const debutSemaine = parisVersUtc(lundi, "00:00")!;
  const finSemaine = parisVersUtc(ajouterJours(lundi, 7), "00:00")!;
  const occupations = (await chargerOccupations(ctx, debutSemaine, finSemaine, salle.id)).sort((a, b) => a.debut.getTime() - b.debut.getTime());
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
  const dateRes = un(p.date);
  const blocages = await chargerBlocagesSalle(ctx, salle.id);
  const maintenant = new Date();
  const bloqueMaintenant = blocages.find((b) => b.debut <= maintenant && b.fin > maintenant);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Salle ${salle.code} – ${salle.nom}`}
        description={`${libellesType[salle.type] ?? salle.type}, ${salle.capacite} places${salle.site ? `, site ${salle.site.nom}` : ""}${salle.batiment ? `, bâtiment ${salle.batiment}` : ""}.`}
        breadcrumbs={[
          { label: "Ma journée", href: "/" },
          { label: "Salles", href: "/salles" },
          { label: salle.code, href: `/salles/${salle.id}` },
        ]}
      />
      <SallesNav courant="/salles" />

      {!salle.active ? (
        <div role="status" className="rounded-md bg-warning-soft px-4 py-3 text-warning-fg">
          <strong>Salle archivée.</strong> Elle ne peut plus être réservée et n’apparaît plus dans les salles libres ; son historique reste consultable.
        </div>
      ) : null}

      {bloqueMaintenant ? (
        <div role="status" className="rounded-md bg-danger-soft px-4 py-3 text-danger-fg">
          <strong>Salle bloquée jusqu’au {formaterJour(bloqueMaintenant.fin)} à {formaterHeure(bloqueMaintenant.fin)}.</strong> {bloqueMaintenant.type} : {bloqueMaintenant.motif}. Elle n’est ni réservable ni proposée dans les salles libres.
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Caractéristiques">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <dt className="text-fg-muted">Type</dt>
            <dd>{libellesType[salle.type] ?? salle.type}</dd>
            <dt className="text-fg-muted">Site</dt>
            <dd>{salle.site ? salle.site.nom : "Non renseigné"}</dd>
            <dt className="text-fg-muted">Capacité</dt>
            <dd>{salle.capacite} places assises</dd>
            <dt className="text-fg-muted">Plan d’accès</dt>
            <dd>{salle.batiment ? `Bâtiment ${salle.batiment}, salle ${salle.code}.` : `Salle ${salle.code}.`}</dd>
            <dt className="text-fg-muted">Équipements</dt>
            <dd>{salle.equipements.length ? salle.equipements.map(libelleEquipement).join(", ") : "Aucun équipement fixe"}</dd>
            <dt className="text-fg-muted">Accessibilité</dt>
            <dd>{salle.pmr ? <StatusBadge tone="success">Accessible PMR</StatusBadge> : <StatusBadge tone="warning">Non accessible PMR</StatusBadge>}</dd>
            <dt className="text-fg-muted">Département propriétaire</dt>
            <dd>{salle.proprietaire?.nom ?? "Aucun"}</dd>
            <dt className="text-fg-muted">Partage</dt>
            <dd>{salle.partage}</dd>
            <dt className="text-fg-muted">Règles de réservation</dt>
            <dd>
              {salle.regles.length === 0 ? (
                "Aucune règle : réservation automatique."
              ) : (
                <ul className="flex flex-col gap-1">
                  {salle.regles.map((r) => (
                    <li key={r.departementId}>
                      {r.departement}{r.proprietaire ? " (propriétaire)" : ""} : {libellesModeReservation[r.mode] ?? r.mode}, priorité {r.priorite}.
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </dl>
        </Card>

        <Card title="Réserver cette salle" className="scroll-mt-20" >
          <div id="reserver" className="scroll-mt-24" />
          {!salle.active ? (
            <p className="text-fg-muted">Cette salle est archivée.</p>
          ) : !peutReserver(ctx.role) ? (
            <p className="text-fg-muted">Un étudiant ne réserve pas en son nom : adressez-vous à votre association ou à un enseignant porteur du projet.</p>
          ) : (
            <FormulaireReservation salleId={salle.id} capacite={salle.capacite} date={dateRes} debut={un(p.debut)} fin={un(p.fin)} effectif={un(p.effectif)} objet={un(p.objet)} />
          )}
        </Card>
      </div>

      {blocages.length > 0 ? (
        <section aria-labelledby="blocages" className="flex flex-col gap-2">
          <h2 id="blocages" className="text-lg font-semibold">
            Blocages en cours et à venir
          </h2>
          <ul className="flex flex-col gap-2">
            {blocages.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusBadge tone="danger">{b.type}</StatusBadge>
                <span className="tabular-nums">du {formaterJour(b.debut)} au {formaterJour(b.fin)}</span>
                <span>{b.motif}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="occupation" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="occupation" className="text-lg font-semibold">
            Occupation de la semaine du {formaterJour(debutSemaine)}
          </h2>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/salles/${salle.id}?semaine=${ajouterJours(lundi, -7)}`}>Semaine précédente</LinkButton>
            <LinkButton href={`/salles/${salle.id}`}>Cette semaine</LinkButton>
            <LinkButton href={`/salles/${salle.id}?semaine=${ajouterJours(lundi, 7)}`}>Semaine suivante</LinkButton>
          </div>
        </div>
        {occupations.length === 0 ? (
          <EmptyState title="Salle libre toute la semaine" description="Aucun cours ni aucune réservation sur cette période." headingLevel={3} />
        ) : (
          <ol className="flex flex-col gap-4">
            {jours.map((jour) => {
              const duJour = occupations.filter((o) => dateParis(o.debut) === jour);
              const instant = parisVersUtc(jour, "12:00")!;
              return (
                <li key={jour} className="rounded-lg border border-border bg-surface p-4">
                  <h3 className="font-medium capitalize">{formaterJour(instant)}</h3>
                  {duJour.length === 0 ? (
                    <p className="mt-1 text-fg-muted">Libre toute la journée.</p>
                  ) : (
                    <ul className="mt-2 flex flex-col gap-2">
                      {duJour.map((o) => (
                        <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium tabular-nums">{formaterPlage(o.debut, o.fin)}</span>
                          <StatusBadge tone={tonOrigine[o.origine]}>{libellesOrigine[o.origine]}</StatusBadge>
                          {o.origine === "cours" ? <Link href={`/cours/seance/${o.id}`}>{o.libelle}</Link> : <span>{o.libelle}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
