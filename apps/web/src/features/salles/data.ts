import "server-only";
import { inTenant, type ServerContext } from "@/server/context";
import type { Occupation } from "./conflits";

export interface SalleVue {
  id: string;
  code: string;
  nom: string;
  batiment: string | null;
  capacite: number;
  type: string;
  equipements: string[];
  pmr: boolean;
  active: boolean;
  proprietaire: { id: string; nom: string } | null;
  departements: { id: string; nom: string }[];
  /** Partage en texte : Privée, Partagée avec…, Commune. */
  partage: string;
}

export async function chargerSalles(ctx: ServerContext, inclureArchivees = false): Promise<SalleVue[]> {
  return inTenant(ctx, async (tx) => {
    const [salles, deps] = await Promise.all([
      tx.room.findMany({
        where: { organizationId: ctx.organizationId, ...(inclureArchivees ? {} : { active: true }) },
        include: { departments: true },
        orderBy: { code: "asc" },
      }),
      tx.organization.findMany({
        where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" },
        select: { id: true, name: true },
      }),
    ]);
    const nom = new Map(deps.map((d) => [d.id, d.name]));
    return salles.map((s) => {
      const liens = s.departments.map((l) => ({ id: l.departmentId, nom: nom.get(l.departmentId) ?? "Département inconnu", proprietaire: l.owner }));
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
        capacite: s.capacity,
        type: s.type,
        equipements: s.equipment,
        pmr: s.accessiblePmr,
        active: s.active,
        proprietaire: proprietaireNoeud,
        departements: liens.map((l) => ({ id: l.id, nom: l.nom })),
        partage,
      };
    });
  });
}

/** Occupations des salles (cours publiés, réservations en attente ou validées) entre deux instants. */
export async function chargerOccupations(ctx: ServerContext, debut: Date, fin: Date, salleId?: string): Promise<Occupation[]> {
  return inTenant(ctx, async (tx) => {
    const [seances, reservations] = await Promise.all([
      tx.session.findMany({
        where: {
          organizationId: ctx.organizationId,
          status: "PUBLIEE",
          roomId: salleId ?? { not: null },
          startsAt: { lt: fin },
          endsAt: { gt: debut },
        },
        include: { course: { select: { code: true, title: true } } },
      }),
      tx.roomBooking.findMany({
        where: {
          organizationId: ctx.organizationId,
          status: { in: ["DEMANDEE", "CONFIRMEE"] },
          ...(salleId ? { roomId: salleId } : {}),
          startsAt: { lt: fin },
          endsAt: { gt: debut },
        },
      }),
    ]);
    return [
      ...seances.map<Occupation>((s) => ({
        id: s.id,
        salleId: s.roomId!,
        debut: s.startsAt,
        fin: s.endsAt,
        origine: "cours",
        libelle: `${s.course.code} ${s.course.title}`,
      })),
      ...reservations.map<Occupation>((r) => ({
        id: r.id,
        salleId: r.roomId,
        debut: r.startsAt,
        fin: r.endsAt,
        origine: r.status === "CONFIRMEE" ? "reservation-validee" : "reservation-attente",
        libelle: r.purpose,
      })),
    ];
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
}

export async function chargerReservations(ctx: ServerContext, mode: "miennes" | "a-valider"): Promise<ReservationVue[]> {
  return inTenant(ctx, async (tx) => {
    const lignes = await tx.roomBooking.findMany({
      where: {
        organizationId: ctx.organizationId,
        ...(mode === "miennes" ? { bookedById: ctx.userId } : { status: "DEMANDEE" }),
      },
      include: { room: { select: { code: true, name: true } }, bookedBy: { select: { firstName: true, lastName: true } } },
      orderBy: { startsAt: "asc" },
    });
    return lignes.map((r) => ({
      id: r.id,
      salleId: r.roomId,
      salle: `${r.room.code} – ${r.room.name}`,
      debut: r.startsAt,
      fin: r.endsAt,
      objet: r.purpose,
      statut: r.status,
      demandeur: `${r.bookedBy.firstName} ${r.bookedBy.lastName}`,
      demandeurId: r.bookedById,
    }));
  });
}
