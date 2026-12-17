import "server-only";
import { inTenant, type ServerContext } from "@/server/context";
import { trouverConflits, type Occupation } from "./conflits";
import { libellesBlocage } from "./libelles";
import { lireOccupations } from "./occupations";
import { CLE_REGLES_SALLES, estRoleDepartement, normaliserRegles, type ReglesSalles } from "./regles";

export interface ReglePartageVue {
  departementId: string;
  departement: string;
  proprietaire: boolean;
  /** Valeur de RoomDepartment.bookingMode. */
  mode: string;
  priorite: number;
}

export interface SalleVue {
  id: string;
  code: string;
  nom: string;
  batiment: string | null;
  site: { id: string; code: string; nom: string } | null;
  capacite: number;
  type: string;
  equipements: string[];
  pmr: boolean;
  active: boolean;
  proprietaire: { id: string; nom: string } | null;
  departements: { id: string; nom: string }[];
  regles: ReglePartageVue[];
  /** Partage en texte : Privée, Partagée avec…, Commune. */
  partage: string;
}

export interface SiteVue {
  id: string;
  code: string;
  nom: string;
}

/** Règles de réservation de l'établissement (paramètre versionné « rooms.rules »), complétées par les valeurs par défaut. */
export async function chargerRegles(ctx: ServerContext): Promise<ReglesSalles> {
  return inTenant(ctx, async (tx) => {
    const p = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId: ctx.organizationId, key: CLE_REGLES_SALLES } } });
    return normaliserRegles(p?.value);
  });
}

export async function chargerSalles(ctx: ServerContext, inclureArchivees = false): Promise<SalleVue[]> {
  return inTenant(ctx, async (tx) => {
    const [salles, deps] = await Promise.all([
      tx.room.findMany({
        where: { organizationId: ctx.organizationId, ...(inclureArchivees ? {} : { active: true }) },
        include: { departments: true, site: { select: { id: true, code: true, name: true } } },
        orderBy: { code: "asc" },
      }),
      tx.organization.findMany({
        where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" },
        select: { id: true, name: true },
      }),
    ]);
    const nom = new Map(deps.map((d) => [d.id, d.name]));
    return salles.map((s) => {
      const liens = s.departments.map((l) => ({
        id: l.departmentId,
        nom: nom.get(l.departmentId) ?? "Département inconnu",
        proprietaire: l.owner,
        mode: l.bookingMode,
        priorite: l.priority,
      }));
      const proprietaire = liens.find((l) => l.proprietaire);
      const proprietaireNoeud = proprietaire ? { id: proprietaire.id, nom: proprietaire.nom } : null;
      let partage: string;
      if (liens.length >= deps.length && deps.length > 1) partage = "Commune à tous les départements";
      else if (liens.length > 1) partage = `Partagée avec ${liens.filter((l) => l.id !== proprietaire?.id).map((l) => l.nom).join(", ")}`;
      else partage = "Privée";
      return {
        id: s.id,
        code: s.code,
        nom: s.name,
        batiment: s.building,
        site: s.site ? { id: s.site.id, code: s.site.code, nom: s.site.name } : null,
        capacite: s.capacity,
        type: s.type,
        equipements: s.equipment,
        pmr: s.accessiblePmr,
        active: s.active,
        proprietaire: proprietaireNoeud,
        departements: liens.map((l) => ({ id: l.id, nom: l.nom })),
        regles: liens.map((l) => ({ departementId: l.id, departement: l.nom, proprietaire: l.proprietaire, mode: l.mode, priorite: l.priorite })),
        partage,
      };
    });
  });
}

/** Sites et temps de trajet entre sites (une ligne par paire, lue dans les deux sens). */
export async function chargerSites(ctx: ServerContext): Promise<{ sites: SiteVue[]; trajets: Map<string, number> }> {
  return inTenant(ctx, async (tx) => {
    const [sites, trajets] = await Promise.all([
      tx.site.findMany({ where: { organizationId: ctx.organizationId }, orderBy: { code: "asc" } }),
      tx.siteTravel.findMany({ where: { organizationId: ctx.organizationId } }),
    ]);
    const map = new Map<string, number>();
    for (const t of trajets) {
      map.set(`${t.fromSiteId}|${t.toSiteId}`, t.minutes);
      map.set(`${t.toSiteId}|${t.fromSiteId}`, t.minutes);
    }
    return { sites: sites.map((s) => ({ id: s.id, code: s.code, nom: s.name })), trajets: map };
  });
}

/** Trajet en minutes entre deux sites : 0 sur le même site, null si non renseigné. */
export function minutesTrajet(trajets: Map<string, number>, de: string | null | undefined, vers: string | null | undefined): number | null {
  if (!de || !vers) return null;
  if (de === vers) return 0;
  return trajets.get(`${de}|${vers}`) ?? null;
}

/** Créneau d'une séance (lien entrant `?seance=<sessionId>` de la recherche de salles libres). */
export async function chargerCreneauSeance(ctx: ServerContext, id: string): Promise<{ debut: Date; fin: Date; libelle: string } | null> {
  return inTenant(ctx, async (tx) => {
    const s = await tx.session.findFirst({
      where: { id, organizationId: ctx.organizationId },
      include: { course: { select: { code: true, title: true } } },
    });
    return s ? { debut: s.startsAt, fin: s.endsAt, libelle: `${s.course.code} ${s.course.title}` } : null;
  });
}

/** Occupations des salles (cours publiés, réservations en attente ou validées, blocages) entre deux instants. */
export async function chargerOccupations(ctx: ServerContext, debut: Date, fin: Date, salleId?: string): Promise<Occupation[]> {
  return inTenant(ctx, (tx) => lireOccupations(tx, ctx.organizationId, debut, fin, { salleId }));
}

export interface BlocageVue {
  id: string;
  type: string;
  debut: Date;
  fin: Date;
  motif: string;
}

/** Blocages en cours ou à venir d'une salle. */
export async function chargerBlocagesSalle(ctx: ServerContext, salleId: string): Promise<BlocageVue[]> {
  return inTenant(ctx, async (tx) => {
    const l = await tx.roomBlock.findMany({
      where: { organizationId: ctx.organizationId, roomId: salleId, endsAt: { gt: new Date() } },
      orderBy: { startsAt: "asc" },
    });
    return l.map((b) => ({ id: b.id, type: libellesBlocage[b.kind] ?? b.kind, debut: b.startsAt, fin: b.endsAt, motif: b.reason }));
  });
}

export interface ReservationVue {
  id: string;
  salleId: string;
  salle: string;
  debut: Date;
  fin: Date;
  objet: string;
  statut: string;
  demandeur: string;
  demandeurId: string;
  effectif: number | null;
  /** Motif de refus ou d'annulation. */
  motif: string | null;
  decideur: string | null;
  serieId: string | null;
  /** Nombre d'occurrences encore actives de la série (demandées ou validées, à venir). */
  serieRestantes: number;
  /** Priorité du département du demandeur sur la salle (file de validation). */
  priorite: number;
  /** Conflit éventuel avec un cours, un blocage ou une autre réservation (file de validation). */
  conflit: string | null;
}

export async function chargerReservations(ctx: ServerContext, mode: "miennes" | "a-valider"): Promise<ReservationVue[]> {
  return inTenant(ctx, async (tx) => {
    const depLimite = mode === "a-valider" && estRoleDepartement(ctx.role) ? ctx.scopeId : null;
    const lignes = await tx.roomBooking.findMany({
      where: {
        organizationId: ctx.organizationId,
        ...(mode === "miennes" ? { bookedById: ctx.userId } : { status: "DEMANDEE" }),
        ...(depLimite ? { room: { departments: { some: { departmentId: depLimite } } } } : {}),
      },
      include: {
        room: { select: { code: true, name: true, departments: { select: { departmentId: true, priority: true } } } },
        bookedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startsAt: "asc" },
    });
    const seriesIds = [...new Set(lignes.flatMap((r) => (r.seriesId ? [r.seriesId] : [])))];
    const decideurs = [...new Set(lignes.flatMap((r) => (r.decidedById ? [r.decidedById] : [])))];
    const maintenant = new Date();
    const [series, personnes] = await Promise.all([
      seriesIds.length
        ? tx.roomBooking.findMany({
            where: { organizationId: ctx.organizationId, seriesId: { in: seriesIds }, status: { in: ["DEMANDEE", "CONFIRMEE"] }, endsAt: { gt: maintenant } },
            select: { seriesId: true },
          })
        : Promise.resolve([]),
      decideurs.length ? tx.user.findMany({ where: { organizationId: ctx.organizationId, id: { in: decideurs } }, select: { id: true, firstName: true, lastName: true } }) : Promise.resolve([]),
    ]);
    const restantes = new Map<string, number>();
    for (const s of series) restantes.set(s.seriesId!, (restantes.get(s.seriesId!) ?? 0) + 1);
    const nomDecideur = new Map(personnes.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));

    let priorites = new Map<string, number>();
    let occupations: Occupation[] = [];
    if (mode === "a-valider" && lignes.length) {
      const adhesions = await tx.membership.findMany({
        where: { organizationId: ctx.organizationId, userId: { in: [...new Set(lignes.map((r) => r.bookedById))] } },
        select: { userId: true, scopeId: true },
      });
      const deps = new Map<string, Set<string>>();
      for (const a of adhesions) deps.set(a.userId, (deps.get(a.userId) ?? new Set()).add(a.scopeId));
      priorites = new Map(
        lignes.map((r) => [r.id, Math.max(0, ...r.room.departments.filter((d) => deps.get(r.bookedById)?.has(d.departmentId)).map((d) => d.priority))]),
      );
      occupations = await lireOccupations(
        tx,
        ctx.organizationId,
        new Date(Math.min(...lignes.map((r) => r.startsAt.getTime()))),
        new Date(Math.max(...lignes.map((r) => r.endsAt.getTime()))),
      );
    }
    const vues = lignes.map<ReservationVue>((r) => {
      const c = trouverConflits({ salleId: r.roomId, debut: r.startsAt, fin: r.endsAt }, occupations.filter((o) => o.id !== r.id))[0];
      return {
        id: r.id,
        salleId: r.roomId,
        salle: `${r.room.code} – ${r.room.name}`,
        debut: r.startsAt,
        fin: r.endsAt,
        objet: r.purpose,
        statut: r.status,
        demandeur: `${r.bookedBy.firstName} ${r.bookedBy.lastName}`,
        demandeurId: r.bookedById,
        effectif: r.attendance,
        motif: r.refusalReason,
        decideur: r.decidedById ? (nomDecideur.get(r.decidedById) ?? null) : null,
        serieId: r.seriesId,
        serieRestantes: r.seriesId ? (restantes.get(r.seriesId) ?? 0) : 0,
        priorite: priorites.get(r.id) ?? 0,
        conflit: c ? `${c.occupation.libelle}${c.bloquant ? "" : " (autre demande en attente)"}` : null,
      };
    });
    return mode === "a-valider" ? vues.sort((a, b) => b.priorite - a.priorite || a.debut.getTime() - b.debut.getTime()) : vues;
  });
}
