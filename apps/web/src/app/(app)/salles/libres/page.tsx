import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { Filtres } from "@/features/salles/Filtres";
import { SallesNav } from "@/features/salles/SallesNav";
import { sallesLibres } from "@/features/salles/conflits";
import { chargerOccupations, chargerSalles } from "@/features/salles/data";
import { libelleEquipement, libellesType } from "@/features/salles/libelles";
import { dateParis, formaterJour, parisVersUtc } from "@/features/salles/temps";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { EmptyState, LinkButton, PageHeader, StatusBadge, TextField } from "@/ui";

export const metadata: Metadata = { title: "Salles libres" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: Params }) {
  assertModuleEnabled("salles");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Salles libres"
        description="Trouvez une salle disponible sur un créneau, puis réservez-la."
        breadcrumbs={[
          { label: "Ma journée", href: "/" },
          { label: "Salles", href: "/salles" },
          { label: "Salles libres", href: "/salles/libres" },
        ]}
      />
      <SallesNav courant="/salles/libres" />
      <Suspense fallback={<Chargement label="Chargement de la recherche" />}>
        <Recherche searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Recherche({ searchParams }: { searchParams: Params }) {
  const [ctx, p] = await Promise.all([getContext(), searchParams]);
  if (!getModule("salles").roles.includes(ctx.role)) return <AccesRefuse />;
  const aujourdhui = dateParis(new Date());
  const date = un(p.date) ?? aujourdhui;
  const debut = un(p.debut) ?? "14:00";
  const fin = un(p.fin) ?? "16:00";
  const cherche = un(p.date) !== undefined;
  const cap = Number(un(p.capacite)) || 0;
  const type = un(p.type);
  const eq = un(p.equipement);
  const pmr = un(p.pmr) === "1";

  const toutes = await chargerSalles(ctx);
  const d = parisVersUtc(date, debut);
  const f = parisVersUtc(date, fin);
  const horairesValides = d && f && f.getTime() > d.getTime();

  let resultats: typeof toutes = [];
  if (cherche && horairesValides) {
    const occupations = await chargerOccupations(ctx, d, f);
    const filtrees = toutes.filter(
      (s) => (!type || type === "tous" || s.type === type) && (!eq || eq === "tous" || s.equipements.includes(eq)) && (!pmr || s.pmr),
    );
    const libres = sallesLibres(filtrees.map((s) => ({ ...s, id: s.id, capacite: s.capacite })), occupations, d, f, Math.max(cap, 1));
    resultats = libres;
  }

  return (
    <>
      <Filtres
        action="/salles/libres"
        q={false}
        valeurs={{ type, capacite: un(p.capacite), equipement: eq, pmr }}
        equipements={toutes.flatMap((s) => s.equipements)}
        avant={
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Date" name="date" type="date" isRequired defaultValue={date} />
            <TextField label="Début" name="debut" type="time" isRequired defaultValue={debut} />
            <TextField label="Fin" name="fin" type="time" isRequired defaultValue={fin} />
          </div>
        }
      />
      {!cherche ? (
        <p className="text-fg-muted">Renseignez la date et le créneau, puis lancez la recherche.</p>
      ) : !horairesValides ? (
        <p role="alert" className="text-danger-fg">Erreur : la date ou les heures sont invalides, ou la fin précède le début.</p>
      ) : (
        <>
          <p role="status" className="text-fg-muted">
            {resultats.length} salle{resultats.length > 1 ? "s" : ""} libre{resultats.length > 1 ? "s" : ""} le {formaterJour(d)} de {debut.replace(":", " h ")} à {fin.replace(":", " h ")}.
          </p>
          <Tableau
            legende="Salles libres sur le créneau"
            lignes={resultats}
            vide={
              <EmptyState
                icon={SearchX}
                title="Aucune salle libre sur ce créneau"
                description="Essayez d’élargir la capacité, de décaler le créneau d’une heure ou de retirer un équipement."
              />
            }
            colonnes={[
              { id: "salle", titre: "Salle", entete: true, cellule: (s) => `${s.code} – ${s.nom}` },
              { id: "type", titre: "Type", cellule: (s) => libellesType[s.type] ?? s.type },
              { id: "cap", titre: "Places", alignDroite: true, cellule: (s) => s.capacite },
              { id: "eq", titre: "Équipements", cellule: (s) => (s.equipements.length ? s.equipements.map(libelleEquipement).join(", ") : "Aucun") },
              { id: "pmr", titre: "Accessibilité", cellule: (s) => (s.pmr ? <StatusBadge tone="success">Accessible PMR</StatusBadge> : <StatusBadge tone="warning">Non accessible PMR</StatusBadge>) },
              { id: "prop", titre: "Propriétaire", cellule: (s) => s.proprietaire?.nom ?? "Aucun" },
              {
                id: "act",
                titre: "Action",
                cellule: (s) => (
                  <LinkButton href={`/salles/${s.id}?date=${date}&debut=${debut}&fin=${fin}#reserver`} aria-label={`Réserver la salle ${s.code}`}>
                    Réserver
                  </LinkButton>
                ),
              },
            ]}
          />
        </>
      )}
    </>
  );
}
