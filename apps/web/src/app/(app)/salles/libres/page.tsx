import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { AccesRefuse } from "@/features/administration/commun/AccesRefuse";
import { Chargement } from "@/features/administration/commun/Chargement";
import { Tableau } from "@/features/administration/commun/Tableau";
import { Filtres } from "@/features/salles/Filtres";
import { ReserverDirect } from "@/features/salles/ReserverDirect";
import { SallesNav } from "@/features/salles/SallesNav";
import { sallesLibres } from "@/features/salles/conflits";
import { chargerCreneauSeance, chargerOccupations, chargerSalles, chargerSites, minutesTrajet } from "@/features/salles/data";
import { libelleEquipement, libellesType } from "@/features/salles/libelles";
import { dateParis, formaterJour, minutesParis, parisVersUtc } from "@/features/salles/temps";
import { assertModuleEnabled } from "@/modules/guard";
import { getModule } from "@/modules/registry";
import { getContext } from "@/server/context";
import { EmptyState, Link, PageHeader, StatusBadge, TextField } from "@/ui";

export const metadata: Metadata = { title: "Trouver une salle" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: Params }) {
  assertModuleEnabled("salles");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Trouver une salle"
        actions={<SallesNav courant="/salles/libres" />}
      />
      <Suspense fallback={<Chargement label="Chargement de la recherche" />}>
        <Recherche searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
/** « 13:00 » devient « 13 h », « 13:30 » devient « 13 h 30 ». */
const hLisible = (hm: string) => hm.replace(/^0?(\d+):00$/, "$1 h").replace(/^0?(\d+):(\d{2})$/, "$1 h $2");

async function Recherche({ searchParams }: { searchParams: Params }) {
  const [ctx, p] = await Promise.all([getContext(), searchParams]);
  if (!getModule("salles").roles.includes(ctx.role)) return <AccesRefuse />;
  const aujourdhui = dateParis(new Date());
  // Lien entrant `?seance=<sessionId>` : la recherche reprend le créneau de la séance à placer.
  const seanceId = un(p.seance);
  const seance = seanceId ? await chargerCreneauSeance(ctx, seanceId) : null;
  const hhmm = (d: Date) => `${String(Math.floor(minutesParis(d) / 60)).padStart(2, "0")}:${String(minutesParis(d) % 60).padStart(2, "0")}`;
  // Sans créneau demandé : la prochaine demi-heure, pour deux heures (8 h le lendemain après 18 h). Les résultats s'affichent tout de suite.
  const maintenant = minutesParis(new Date());
  const prochaine = Math.max(8 * 60, Math.ceil(maintenant / 30) * 30);
  const demain = prochaine > 18 * 60;
  const defautDate = demain ? new Date(Date.parse(`${aujourdhui}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : aujourdhui;
  const defautDebut = demain ? 8 * 60 : prochaine;
  const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const date = un(p.date) ?? (seance ? dateParis(seance.debut) : defautDate);
  const debut = un(p.debut) ?? (seance ? hhmm(seance.debut) : hm(defautDebut));
  const fin = un(p.fin) ?? (seance ? hhmm(seance.fin) : hm(Math.min(defautDebut + 120, 20 * 60)));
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
  if (horairesValides) {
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
    {
      id: "salle",
      titre: "Salle",
      entete: true,
      cellule: (s: (typeof toutes)[number]) => (
        <>
          <Link href={`/salles/${s.id}`}>{s.code} – {s.nom}</Link>
          <span className="block text-sm font-normal text-fg-muted">{s.site?.nom ?? "Site non renseigné"}</span>
        </>
      ),
    },
    ...(siteChoisi ? [{ id: "trajet", titre: "Trajet", cellule: (s: (typeof toutes)[number]) => trajet(s) }] : []),
    { id: "type", titre: "Type et places", cellule: (s: (typeof toutes)[number]) => `${libellesType[s.type] ?? s.type}, ${s.capacite} places` },
    { id: "eq", titre: "Équipements", cellule: (s: (typeof toutes)[number]) => (s.equipements.length ? s.equipements.map(libelleEquipement).join(", ") : "Aucun") },
    {
      id: "pmr",
      titre: "Accessible PMR",
      cellule: (s: (typeof toutes)[number]) => (s.pmr ? <StatusBadge tone="success">Oui</StatusBadge> : <StatusBadge tone="warning">Non</StatusBadge>),
    },
    {
      id: "act",
      titre: "Action",
      cellule: (s: (typeof toutes)[number]) => (
        <ReserverDirect
          salleId={s.id}
          code={s.code}
          nom={s.nom}
          capacite={s.capacite}
          date={date}
          debut={debut}
          fin={fin}
          effectif={cap ? String(cap) : undefined}
          creneau={d ? `Le ${formaterJour(d)} de ${hLisible(debut)} à ${hLisible(fin)}` : ""}
        />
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
          <>
            {seance ? <p className="w-full text-fg-muted">Créneau repris de la séance {seance.libelle}.</p> : null}
            <div className="w-52"><TextField label="Date" name="date" type="date" isRequired defaultValue={date} /></div>
            <div className="w-28"><TextField label="Début" name="debut" type="time" isRequired defaultValue={debut} /></div>
            <div className="w-28"><TextField label="Fin" name="fin" type="time" isRequired defaultValue={fin} /></div>
          </>
        }
      />
      {!horairesValides ? (
        <p role="alert" className="text-danger-fg">Erreur : la date ou les heures sont invalides, ou la fin précède le début.</p>
      ) : (
        <>
          <p role="status" className="text-fg-muted">
            {resultats.length} salle{resultats.length > 1 ? "s" : ""} libre{resultats.length > 1 ? "s" : ""} le {formaterJour(d)} de {hLisible(debut)} à {hLisible(fin)}.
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
