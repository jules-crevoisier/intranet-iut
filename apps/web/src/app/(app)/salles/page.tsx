import type { Metadata } from "next";
import { Suspense } from "react";
import { DoorOpen } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { Filtres } from "@/features/salles/Filtres";
import { SallesNav } from "@/features/salles/SallesNav";
import { chargerSalles, chargerSites } from "@/features/salles/data";
import { libelleEquipement, libellesType } from "@/features/salles/libelles";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { EmptyState, Link, PageHeader, StatusBadge } from "@/ui";

export const metadata: Metadata = { title: "Salles" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: Params }) {
  assertModuleEnabled("salles");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Salles"
        description="Parc de salles partagé entre départements : capacités, équipements et accessibilité."
        breadcrumbs={[{ label: "Ma journée", href: "/" }, { label: "Salles", href: "/salles" }]}
      />
      <SallesNav courant="/salles" />
      <Suspense fallback={<Chargement label="Chargement des salles" />}>
        <Parc searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Parc({ searchParams }: { searchParams: Params }) {
  const [ctx, p] = await Promise.all([getContext(), searchParams]);
  if (!getModule("salles").roles.includes(ctx.role)) return <AccesRefuse />;
  const [toutes, { sites }] = await Promise.all([chargerSalles(ctx), chargerSites(ctx)]);
  const q = (un(p.q) ?? "").trim().toLowerCase();
  const type = un(p.type);
  const cap = Number(un(p.capacite)) || 0;
  const eq = un(p.equipement);
  const pmr = un(p.pmr) === "1";
  const site = un(p.site);
  const salles = toutes.filter(
    (s) =>
      (!q || `${s.code} ${s.nom}`.toLowerCase().includes(q)) &&
      (!type || type === "tous" || s.type === type) &&
      s.capacite >= cap &&
      (!eq || eq === "tous" || s.equipements.includes(eq)) &&
      (!pmr || s.pmr) &&
      (!site || site === "tous" || s.site?.id === site),
  );
  return (
    <>
      <Filtres
        action="/salles"
        valeurs={{ q, type, capacite: un(p.capacite), equipement: eq, pmr, site }}
        sites={sites.map((x) => ({ id: x.id, label: x.nom }))}
        equipements={toutes.flatMap((s) => s.equipements)}
      />
      <p role="status" className="text-fg-muted">
        {salles.length} salle{salles.length > 1 ? "s" : ""} sur {toutes.length}.
      </p>
      <Tableau
        legende="Parc de salles"
        lignes={salles}
        vide={
          <EmptyState
            icon={DoorOpen}
            title={toutes.length === 0 ? "Aucune salle déclarée" : "Aucune salle ne correspond à ces filtres"}
            description={toutes.length === 0 ? "Les salles de l’établissement apparaîtront ici." : "Élargissez la capacité ou retirez un équipement."}
          />
        }
        colonnes={[
          { id: "salle", titre: "Salle", entete: true, cellule: (s) => <Link href={`/salles/${s.id}`}>{s.code} – {s.nom}</Link> },
          { id: "site", titre: "Site", cellule: (s) => (s.site ? `${s.site.nom}${s.batiment ? `, bâtiment ${s.batiment}` : ""}` : (s.batiment ? `Bâtiment ${s.batiment}` : "Non renseigné")) },
          { id: "type", titre: "Type", cellule: (s) => libellesType[s.type] ?? s.type },
          { id: "cap", titre: "Places", alignDroite: true, cellule: (s) => s.capacite },
          { id: "eq", titre: "Équipements", cellule: (s) => (s.equipements.length ? s.equipements.map(libelleEquipement).join(", ") : "Aucun") },
          {
            id: "pmr",
            titre: "Accessibilité",
            cellule: (s) => (s.pmr ? <StatusBadge tone="success">Accessible PMR</StatusBadge> : <StatusBadge tone="warning">Non accessible PMR</StatusBadge>),
          },
          { id: "prop", titre: "Département propriétaire", cellule: (s) => s.proprietaire?.nom ?? "Aucun" },
          { id: "partage", titre: "Partage", cellule: (s) => s.partage },
        ]}
      />
    </>
  );
}
