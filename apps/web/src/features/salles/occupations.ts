import "server-only";
import type { TenantTx } from "@nexus/db";
import type { Occupation } from "./conflits";
import { libellesBlocage } from "./libelles";

/**
 * Occupations des salles entre deux instants : séances publiées, réservations en attente ou validées et blocages (RoomBlock).
 * Un blocage rend la salle ni réservable ni plaçable : il est bloquant comme un cours.
 */
export async function lireOccupations(
  tx: TenantTx,
  organizationId: string,
  debut: Date,
  fin: Date,
  options: { salleId?: string; exclureReservation?: string } = {},
): Promise<Occupation[]> {
  const { salleId, exclureReservation } = options;
  const [seances, reservations, blocages] = await Promise.all([
    tx.session.findMany({
      where: { organizationId, status: "PUBLIEE", roomId: salleId ?? { not: null }, startsAt: { lt: fin }, endsAt: { gt: debut } },
      include: { course: { select: { code: true, title: true } } },
    }),
    tx.roomBooking.findMany({
      where: {
        organizationId,
        status: { in: ["DEMANDEE", "CONFIRMEE"] },
        ...(salleId ? { roomId: salleId } : {}),
        ...(exclureReservation ? { id: { not: exclureReservation } } : {}),
        startsAt: { lt: fin },
        endsAt: { gt: debut },
      },
    }),
    tx.roomBlock.findMany({
      where: { organizationId, ...(salleId ? { roomId: salleId } : {}), startsAt: { lt: fin }, endsAt: { gt: debut } },
    }),
  ]);
  return [
    ...seances.map<Occupation>((s) => ({ id: s.id, salleId: s.roomId!, debut: s.startsAt, fin: s.endsAt, origine: "cours", libelle: `${s.course.code} ${s.course.title}` })),
    ...reservations.map<Occupation>((r) => ({
      id: r.id,
      salleId: r.roomId,
      debut: r.startsAt,
      fin: r.endsAt,
      origine: r.status === "CONFIRMEE" ? "reservation-validee" : "reservation-attente",
      libelle: r.purpose,
    })),
    ...blocages.map<Occupation>((b) => ({
      id: b.id,
      salleId: b.roomId,
      debut: b.startsAt,
      fin: b.endsAt,
      origine: "blocage",
      libelle: `${libellesBlocage[b.kind] ?? b.kind} : ${b.reason}`,
    })),
  ];
}
