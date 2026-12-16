import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { etudiantsEvaluation, nomComplet } from "./data";
import { dureePourEtudiant, surveillantsRequis } from "./examen-salle";

export interface TableExamen {
  id: string;
  numero: number;
  adapte: boolean;
  signeLe: Date | null;
  etudiantId: string;
  nom: string;
  numeroEtudiant: string;
  duree: number;
}

export interface SalleExamen {
  id: string;
  salle: { id: string; nom: string; capacite: number; accessible: boolean };
  debut: Date;
  duree: number;
  alterne: boolean;
  convoqueLe: Date | null;
  tables: TableExamen[];
  surveillants: { userId: string; nom: string; responsable: boolean }[];
  incidents: { id: string; type: string; description: string; quand: Date; auteur: string; etudiant: string | null }[];
  requis: number;
}

export interface OrganisationExamen {
  ev: { id: string; titre: string; matiere: string; date: Date | null; bareme: number };
  nbConcernes: number;
  salles: SalleExamen[];
  sansTable: string[];
}

/** Salles, tables, surveillants et incidents d'une épreuve. Les droits sont vérifiés par l'appelant. */
export async function organisationExamen(tx: TenantTx, ctx: ServerContext, evaluationId: string): Promise<OrganisationExamen | null> {
  const ev = await tx.evaluation.findFirst({ where: { id: evaluationId, organizationId: ctx.organizationId }, include: { course: { select: { code: true, title: true } } } });
  if (!ev) return null;
  const concernes = (await etudiantsEvaluation(tx, ctx.organizationId, ev)).filter((c) => !c.demissionnaire);
  const parId = new Map(concernes.map((c) => [c.id, c]));
  const plans = await tx.examRoomPlan.findMany({
    where: { evaluationId, organizationId: ctx.organizationId },
    include: {
      room: { select: { id: true, name: true, capacity: true, accessiblePmr: true } },
      seats: { include: { student: { select: { firstName: true, lastName: true, studentProfile: { select: { studentNumber: true } } } } }, orderBy: { seatNumber: "asc" } },
      supervisors: { include: { user: { select: { firstName: true, lastName: true } } } },
      incidents: { include: { author: { select: { firstName: true, lastName: true } }, student: { select: { firstName: true, lastName: true } } }, orderBy: { occurredAt: "asc" } },
    },
    orderBy: { startsAt: "asc" },
  });
  const places = new Set(plans.flatMap((p) => p.seats.map((s) => s.studentId)));
  const salles: SalleExamen[] = plans.map((p) => ({
    id: p.id,
    salle: { id: p.room.id, nom: p.room.name, capacite: p.room.capacity, accessible: p.room.accessiblePmr },
    debut: p.startsAt,
    duree: p.durationMinutes,
    alterne: p.alternate,
    convoqueLe: p.convokedAt,
    tables: p.seats.map((s) => ({
      id: s.id,
      numero: s.seatNumber,
      adapte: s.adapted,
      signeLe: s.signedAt,
      etudiantId: s.studentId,
      nom: nomComplet(s.student),
      numeroEtudiant: s.student.studentProfile?.studentNumber ?? "",
      duree: dureePourEtudiant(p.durationMinutes, parId.get(s.studentId)?.amenagements ?? [], ev.date ?? p.startsAt),
    })),
    surveillants: p.supervisors.map((s) => ({ userId: s.userId, nom: nomComplet(s.user), responsable: s.isHead })).sort((a, b) => Number(b.responsable) - Number(a.responsable) || a.nom.localeCompare(b.nom, "fr")),
    incidents: p.incidents.map((i) => ({ id: i.id, type: i.kind, description: i.description, quand: i.occurredAt, auteur: nomComplet(i.author), etudiant: i.student ? nomComplet(i.student) : null })),
    requis: surveillantsRequis(p.seats.length),
  }));
  return {
    ev: { id: ev.id, titre: ev.title, matiere: `${ev.course.code} ${ev.course.title}`, date: ev.date, bareme: ev.maxScore },
    nbConcernes: concernes.length,
    salles,
    sansTable: concernes.filter((c) => !places.has(c.id)).map((c) => c.nom),
  };
}

export interface ConvocationEtudiant {
  evaluationId: string;
  titre: string;
  matiere: string;
  debut: Date;
  salle: string;
  table: number;
  adapte: boolean;
  duree: number;
}

/** Convocations publiées d'un étudiant (épreuves à venir ou du jour). */
export async function mesConvocations(tx: TenantTx, ctx: ServerContext): Promise<ConvocationEtudiant[]> {
  const depuis = new Date(Date.now() - 6 * 3_600_000);
  const seats = await tx.examSeat.findMany({
    where: { organizationId: ctx.organizationId, studentId: ctx.userId, plan: { convokedAt: { not: null }, startsAt: { gte: depuis } } },
    include: { plan: { include: { room: { select: { name: true } }, evaluation: { select: { id: true, title: true, course: { select: { code: true, title: true } } } } } } },
  });
  const acc = await tx.accommodation.findMany({ where: { organizationId: ctx.organizationId, enrollment: { studentId: ctx.userId } }, select: { kind: true, extraTimeRatio: true, validFrom: true, validUntil: true } });
  return seats
    .map((s) => ({
      evaluationId: s.plan.evaluation.id,
      titre: s.plan.evaluation.title,
      matiere: `${s.plan.evaluation.course.code} ${s.plan.evaluation.course.title}`,
      debut: s.plan.startsAt,
      salle: s.plan.room.name,
      table: s.seatNumber,
      adapte: s.adapted,
      duree: dureePourEtudiant(s.plan.durationMinutes, acc, s.plan.startsAt),
    }))
    .sort((a, b) => a.debut.getTime() - b.debut.getTime());
}

export interface SurveillanceEnseignant {
  evaluationId: string;
  titre: string;
  matiere: string;
  debut: Date;
  salle: string;
  responsable: boolean;
  etudiants: number;
}

export async function mesSurveillances(tx: TenantTx, ctx: ServerContext): Promise<SurveillanceEnseignant[]> {
  const depuis = new Date(Date.now() - 6 * 3_600_000);
  const rows = await tx.examSupervisor.findMany({
    where: { organizationId: ctx.organizationId, userId: ctx.userId, plan: { startsAt: { gte: depuis } } },
    include: { plan: { include: { room: { select: { name: true } }, seats: { select: { id: true } }, evaluation: { select: { id: true, title: true, course: { select: { code: true, title: true } } } } } } },
  });
  return rows
    .map((r) => ({ evaluationId: r.plan.evaluation.id, titre: r.plan.evaluation.title, matiere: `${r.plan.evaluation.course.code} ${r.plan.evaluation.course.title}`, debut: r.plan.startsAt, salle: r.plan.room.name, responsable: r.isHead, etudiants: r.plan.seats.length }))
    .sort((a, b) => a.debut.getTime() - b.debut.getTime());
}
