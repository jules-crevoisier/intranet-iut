import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { Filtres } from "@/features/salles/Filtres";
import { SallesNav } from "@/features/salles/SallesNav";
import { sallesLibres } from "@/features/salles/conflits";
import { chargerCreneauSeance, chargerOccupations, chargerSalles, chargerSites, minutesTrajet } from "@/features/salles/data";
import { libelleEquipement, libellesType } from "@/features/salles/libelles";
import { dateParis, formaterJour, minutesParis, parisVersUtc } from "@/features/salles/temps";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { EmptyState, Link, LinkButton, PageHeader, StatusBadge, TextField } from "@/ui";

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
  // Lien entrant `?seance=<sessionId>` : la recherche reprend le créneau de la séance à placer.
  const seanceId = un(p.seance);
  const seance = seanceId ? await chargerCreneauSeance(ctx, seanceId) : null;
  const hhmm = (d: Date) => `${String(Math.floor(minutesParis(d) / 60)).padStart(2, "0")}:${String(minutesParis(d) % 60).padStart(2, "0")}`;
  const date = un(p.date) ?? (seance ? dateParis(seance.debut) : aujourdhui);
  const debut = un(p.debut) ?? (seance ? hhmm(seance.debut) : "14:00");
  const fin = un(p.fin) ?? (seance ? hhmm(seance.fin) : "16:00");
  const cherche = un(p.date) !== undefined || seance !== null;
  const cap = Number(un(p.capacite)) || 0;
  const type = un(p.type);
  const eq = un(p.equipement);
  const pmr = un(p.pmr) === "1";
  const siteChoisi = un(p.site) && un(p.site) !== "tous" ? un(p.site) : undefined;

  const [toutes, { sites, trajets }] = await Promise.all([chargerSalles(ctx), chargerSites(ctx)]);
  const d = parisVersUtc(date, debut);
  const f = parisVersUtc(date, fin);
  const horairesValides = d && f && f.getTime() > d.getTime();

  let resultats: typeof toutes = [];
  let ailleurs: typeof toutes = [];
  if (cherche && horairesValides) {
    // Les blocages (travaux, maintenance, événements) font partie des occupations : une salle bloquée n'est jamais proposée.
    const occupations = await chargerOccupations(ctx, d, f);
    const filtrees = toutes.filter(
      (s) => (!type || type === "tous" || s.type === type) && (!eq || eq === "tous" || s.equipements.includes(eq)) && (!pmr || s.pmr),
    );
    const libres = sallesLibres(filtrees.map((s) => ({ ...s, id: s.id, capacite: s.capacite })), occupations, d, f, Math.max(cap, 1));
    resultats = siteChoisi ? libres.filter((s) => s.site?.id === siteChoisi) : libres;
    // Sur le site choisi, sinon les salles des autres sites, les plus proches d'abord.
    if (siteChoisi) {
      const proche = (s: (typeof libres)[number]) => minutesTrajet(trajets, siteChoisi, s.site?.id) ?? Number.MAX_SAFE_INTEGER;
      ailleurs = libres.filter((s) => s.site?.id !== siteChoisi).sort((a, b) => proche(a) - proche(b));
    }
  }
  const nomSite = sites.find((x) => x.id === siteChoisi)?.nom;
  const trajet = (s: (typeof toutes)[number]) => {
    if (!siteChoisi) return "Non applicable";
    const m = minutesTrajet(trajets, siteChoisi, s.site?.id);
    return m === null ? "Non renseigné" : m === 0 ? "Même site" : `${m} min depuis ${nomSite}`;
  };
  const colonnesSalles = [
    { id: "salle", titre: "Salle", entete: true, cellule: (s: (typeof toutes)[number]) => <Link href={`/salles/${s.id}`}>{s.code} – {s.nom}</Link> },
    { id: "site", titre: "Site", cellule: (s: (typeof toutes)[number]) => s.site?.nom ?? "Non renseigné" },
    ...(siteChoisi ? [{ id: "trajet", titre: "Trajet", cellule: (s: (typeof toutes)[number]) => trajet(s) }] : []),
    { id: "type", titre: "Type", cellule: (s: (typeof toutes)[number]) => libellesType[s.type] ?? s.type },
    { id: "cap", titre: "Places", alignDroite: true, cellule: (s: (typeof toutes)[number]) => s.capacite },
    { id: "eq", titre: "Équipements", cellule: (s: (typeof toutes)[number]) => (s.equipements.length ? s.equipements.map(libelleEquipement).join(", ") : "Aucun") },
    {
      id: "pmr",
      titre: "Accessibilité",
      cellule: (s: (typeof toutes)[number]) => (s.pmr ? <StatusBadge tone="success">Accessible PMR</StatusBadge> : <StatusBadge tone="warning">Non accessible PMR</StatusBadge>),
    },
    {
      id: "act",
      titre: "Action",
      cellule: (s: (typeof toutes)[number]) => (
        <LinkButton href={`/salles/${s.id}?date=${date}&debut=${debut}&fin=${fin}${cap ? `&effectif=${cap}` : ""}#reserver`} aria-label={`Réserver la salle ${s.code}`}>
          Réserver
        </LinkButton>
      ),
    },
  ];

  return (
    <>
      <Filtres
        action="/salles/libres"
        q={false}
        valeurs={{ type, capacite: un(p.capacite), equipement: eq, pmr, site: siteChoisi }}
        sites={sites.map((x) => ({ id: x.id, label: x.nom }))}
        equipements={toutes.flatMap((s) => s.equipements)}
        avant={
          <div className="flex flex-col gap-4">
            {seance ? <p className="text-fg-muted">Créneau repris de la séance {seance.libelle}.</p> : null}
            <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Date" name="date" type="date" isRequired defaultValue={date} />
            <TextField label="Début" name="debut" type="time" isRequired defaultValue={debut} />
            <TextField label="Fin" name="fin" type="time" isRequired defaultValue={fin} />
            </div>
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
                description={
                  siteChoisi && ailleurs.length
                    ? `Aucune salle libre sur le site ${nomSite} : des salles d’autres sites sont proposées ci-dessous, avec le temps de trajet.`
                    : "Essayez d’élargir la capacité, de décaler le créneau d’une heure ou de retirer un équipement."
                }
              />
            }
            colonnes={colonnesSalles}
          />
          {resultats.length === 0 && ailleurs.length > 0 ? (
            <section aria-labelledby="ailleurs" className="flex flex-col gap-3">
              <h2 id="ailleurs" className="text-lg font-semibold">
                Salles libres sur d’autres sites
              </h2>
              <Tableau legende="Salles libres sur les autres sites" lignes={ailleurs} colonnes={colonnesSalles} />
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
