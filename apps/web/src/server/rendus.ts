import "server-only";
import { connection } from "next/server";
import { getOwnGroupIds } from "@/features/emploi-du-temps/queries";
import { addDays, formatDayLong, parisParts, ymdToUtc } from "@/features/emploi-du-temps/dates";
import { inTenant, type ServerContext } from "./context";

/** Rendus, oraux et évaluations datés : ce que l'agenda et « Prochains rendus » affichent. */

export const deadlineKindLabel: Record<string, string> = {
  SAE: "SAÉ",
  PROJET: "Projet",
  ORAL: "Oral",
  DS: "Devoir surveillé",
  TP_NOTE: "TP noté",
  CONTROLE_CONTINU: "Contrôle continu",
  AUTRE: "Évaluation",
};

export interface DeadlineLine {
  id: string;
  title: string;
  course: string;
  courseCode: string;
  kind: string;
  kindLabel: string;
  ymd: string;
  dayLabel: string;
  /** Jours restants (0 = aujourd'hui). */
  daysLeft: number;
}

export interface CampusDay {
  id: string;
  title: string;
  kind: string;
  startYmd: string;
  endYmd: string;
}

const ymdOf = (d: Date) => d.toISOString().slice(0, 10);

function daysBetween(a: string, b: string): number {
  return Math.round((ymdToUtc(b).getTime() - ymdToUtc(a).getTime()) / 86_400_000);
}

/** « aujourd’hui », « demain », « dans 3 jours », « dans 2 semaines ». */
export function countdown(days: number): string {
  if (days <= 0) return "aujourd’hui";
  if (days === 1) return "demain";
  if (days < 14) return `dans ${days} jours`;
  return `dans ${Math.round(days / 7)} semaines`;
}

async function scopeWhere(ctx: ServerContext) {
  if (ctx.role === "etudiant") {
    const groups = await getOwnGroupIds(ctx);
    return { OR: [{ groupId: null }, { groupId: { in: groups } }] };
  }
  if (ctx.role === "enseignant") return { course: { staff: { some: { teacherId: ctx.userId } } } };
  return {};
}

/** Évaluations datées entre deux jours (inclus), filtrées pour la personne. */
export async function loadDeadlinesBetween(ctx: ServerContext, fromYmd: string, toYmd: string, limit = 200): Promise<DeadlineLine[]> {
  await connection();
  const today = parisParts(new Date()).ymd;
  const personal = await scopeWhere(ctx);
  return inTenant(ctx, async (tx) => {
    const scope = await tx.organization.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.scopeId }, select: { kind: true } });
    const dept = scope?.kind === "DEPARTEMENT" ? { course: { departmentId: ctx.scopeId } } : {};
    const rows = await tx.evaluation.findMany({
      where: { organizationId: ctx.organizationId, date: { gte: ymdToUtc(fromYmd), lte: ymdToUtc(toYmd) }, AND: [personal, dept] },
      orderBy: [{ date: "asc" }, { title: "asc" }],
      take: limit,
      select: { id: true, title: true, kind: true, date: true, course: { select: { title: true, code: true } } },
    });
    return rows.map((r) => {
      const ymd = ymdOf(r.date!);
      const daysLeft = daysBetween(today, ymd);
      return {
        id: r.id,
        title: r.title,
        course: r.course.title,
        courseCode: r.course.code,
        kind: r.kind,
        kindLabel: deadlineKindLabel[r.kind] ?? r.kind,
        ymd,
        dayLabel: formatDayLong(ymd),
        daysLeft,
      };
    });
  });
}

export async function loadUpcomingDeadlines(ctx: ServerContext, limit = 5): Promise<DeadlineLine[]> {
  const today = parisParts(new Date()).ymd;
  return loadDeadlinesBetween(ctx, today, addDays(today, 120), limit);
}

/** Évènements du calendrier de l'établissement qui touchent la période. */
export async function loadCampusDays(ctx: ServerContext, fromYmd: string, toYmd: string): Promise<CampusDay[]> {
  await connection();
  return inTenant(ctx, async (tx) => {
    const rows = await tx.calendarEvent.findMany({
      where: { organizationId: ctx.organizationId, groupId: null, startsOn: { lte: ymdToUtc(toYmd) }, endsOn: { gte: ymdToUtc(fromYmd) } },
      orderBy: { startsOn: "asc" },
      select: { id: true, title: true, kind: true, startsOn: true, endsOn: true },
    });
    return rows.map((r) => ({ id: r.id, title: r.title, kind: r.kind, startYmd: ymdOf(r.startsOn), endYmd: ymdOf(r.endsOn) }));
  });
}
