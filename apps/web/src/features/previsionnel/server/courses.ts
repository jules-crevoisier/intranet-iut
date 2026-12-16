import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { computeService, toHetd, type Hours, type ServiceSummary } from "../lib/hetd";
import { personName } from "../lib/labels";
import { checkCourse, type Issue, type QualityCourse } from "../lib/quality";
import { loadScope, loadSettings, type ModuleSettings, type Scope } from "./scope";
import type { CourseLevel } from "../lib/labels";


export interface MaquetteRow {
  id: string;
  code: string;
  title: string;
  programId: string;
  programCode: string;
  periodId: string;
  periodCode: string;
  periodNumber: number;
  ue: { code: string; name: string; coefficient: number }[];
  hours: Required<Hours>;
  sessionMinutes: number;
  groupsTd: number;
  groupsTp: number;
  leadName: string | null;
  leadId: string | null;
  staffCount: number;
  level: CourseLevel;
  /** Résumé textuel des anomalies, pour l'accessibilité (jamais la couleur seule). */
  issues: { code: Issue["code"]; severity: "error" | "warning"; message: string; tab: Issue["tab"]; href: string }[];
  mine: boolean;
}

export interface MaquetteData {
  scope: Scope;
  settings: ModuleSettings;
  periods: { id: string; code: string; number: number }[];
  programs: { id: string; code: string; name: string }[];
  rows: MaquetteRow[];
}

const courseInclude = {
  program: { select: { id: true, code: true, name: true } },
  period: { select: { id: true, code: true, number: true } },
  coefficients: { select: { coefficient: true, teachingUnit: { select: { code: true, name: true } } } },
  staff: {
    select: {
      teacherId: true, lead: true, hoursCm: true, hoursTd: true, hoursTp: true, hoursPtut: true,
      teacher: { select: { firstName: true, lastName: true } },
    },
  },
  progression: { select: { durationMinutes: true } },
} as const;

export function qualityInput(c: {
  id: string; code: string; title: string; status: string; hoursCm: number; hoursTd: number; hoursTp: number; hoursPtut: number;
  sessionMinutes: number; groupsTd: number; groupsTp: number;
  staff: { teacherId: string; lead: boolean; hoursCm: number; hoursTd: number; hoursTp: number; hoursPtut: number }[];
  progression: { durationMinutes: number }[];
  coefficients: unknown[];
}): QualityCourse {
  return {
    id: c.id, code: c.code, title: c.title, inactive: c.status === "HORS_SERVICE",
    hours: { CM: c.hoursCm, TD: c.hoursTd, TP: c.hoursTp, PTUT: c.hoursPtut },
    sessionMinutes: c.sessionMinutes, groupsTd: c.groupsTd, groupsTp: c.groupsTp,
    staff: c.staff.map((s) => ({ teacherId: s.teacherId, lead: s.lead, hours: { CM: s.hoursCm, TD: s.hoursTd, TP: s.hoursTp, PTUT: s.hoursPtut } })),
    progression: { count: c.progression.length, minutes: c.progression.reduce((s, p) => s + p.durationMinutes, 0) },
    coefficientCount: c.coefficients.length,
  };
}

export async function loadMaquette(tx: TenantTx, ctx: ServerContext): Promise<MaquetteData> {
  const scope = await loadScope(tx, ctx);
  const settings = await loadSettings(tx, ctx, scope);
  if (!scope.year) return { scope, settings, periods: [], programs: [], rows: [] };
  const [periods, programs, courses] = await Promise.all([
    tx.period.findMany({ where: { organizationId: ctx.organizationId, academicYearId: scope.year.id }, orderBy: { number: "asc" }, select: { id: true, code: true, number: true } }),
    tx.program.findMany({ where: { organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds }, parentId: { not: null } }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    tx.course.findMany({
      where: { organizationId: ctx.organizationId, academicYearId: scope.year.id, departmentId: { in: scope.departmentIds } },
      include: courseInclude,
      orderBy: [{ period: { number: "asc" } }, { code: "asc" }],
    }),
  ]);
  const rows: MaquetteRow[] = courses.map((c) => {
    const lead = c.staff.find((s) => s.lead);
    const issues: Issue[] = checkCourse(qualityInput(c));
    return {
      id: c.id, code: c.code, title: c.title,
      programId: c.program.id, programCode: c.program.code,
      periodId: c.period.id, periodCode: c.period.code, periodNumber: c.period.number,
      ue: c.coefficients.map((k) => ({ code: k.teachingUnit.code, name: k.teachingUnit.name, coefficient: k.coefficient })),
      hours: { CM: c.hoursCm, TD: c.hoursTd, TP: c.hoursTp, PTUT: c.hoursPtut },
      sessionMinutes: c.sessionMinutes, groupsTd: c.groupsTd, groupsTp: c.groupsTp,
      leadName: lead ? personName(lead.teacher) : null, leadId: lead?.teacherId ?? null, staffCount: c.staff.length,
      level: c.status,
      issues: issues.map((i) => ({ code: i.code, severity: i.severity, message: i.message, tab: i.tab, href: `/previsionnel/matieres/${c.id}?onglet=${i.tab}` })),
      mine: c.staff.some((s) => s.teacherId === ctx.userId),
    };
  });
  return { scope, settings, periods, programs, rows };
}

export interface TeacherService {
  teacherId: string;
  name: string;
  code: string;
  statusLabel: string;
  homeDepartmentId: string | null;
  due: number | null;
  /** Nombre de lignes issues de fiches non encore validées (le service est alors provisoire). */
  provisionalLines: number;
  /** Décharges de l'année (ServiceReduction), déjà retranchées du service dû dans le résumé. */
  reductions: { id: string; kind: string; label: string; hours: number }[];
  /** Part comptée par ligne en co-enseignement (clé : courseId), absente si la totalité est comptée. */
  coTeaching: Record<string, number>;
  /** Nom du département de chaque matière (clé : courseId). */
  departments: Record<string, string>;
  summary: ServiceSummary;
}

const TEACHER_STATUS_LABEL: Record<string, string> = {
  TITULAIRE: "Titulaire", CONTRACTUEL: "Contractuel", VACATAIRE: "Vacataire", ATER: "ATER", DOCTORANT: "Doctorant",
};

/** Services de tous les enseignants du périmètre (une ligne par enseignant), en HETD. Décharges et co-enseignement inclus. */
export async function loadServices(tx: TenantTx, ctx: ServerContext, only?: string): Promise<{ scope: Scope; settings: ModuleSettings; services: TeacherService[] }> {
  const scope = await loadScope(tx, ctx);
  const settings = await loadSettings(tx, ctx, scope);
  if (!scope.year) return { scope, settings, services: [] };
  const [members, deptNodes] = await Promise.all([
    tx.user.findMany({
      where: {
        organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null },
        ...(only ? { id: only } : { memberships: { some: { scopeId: { in: scope.departmentIds }, role: { in: ["ENSEIGNANT", "VACATAIRE", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "RESPONSABLE_EDT"] } } } }),
      },
      select: {
        id: true, firstName: true, lastName: true,
        teacherProfile: { select: { code: true, status: true, annualServiceHours: true, homeDepartmentId: true } },
        courseStaff: {
          where: { course: { academicYearId: scope.year.id, status: { not: "HORS_SERVICE" } } },
          select: {
            hoursCm: true, hoursTd: true, hoursTp: true, hoursPtut: true, coTeaching: true, coTeachingShare: true,
            course: { select: { id: true, code: true, title: true, status: true, departmentId: true } },
          },
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true, name: true } }),
  ]);
  const deptName = new Map(deptNodes.map((d) => [d.id, d.name]));
  const reductions = members.length
    ? await tx.serviceReduction.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: scope.year.id, teacherId: { in: members.map((m) => m.id) } },
        orderBy: { createdAt: "asc" },
        select: { id: true, teacherId: true, kind: true, label: true, hours: true },
      })
    : [];
  const services: TeacherService[] = members.map((u) => {
    const coTeaching: Record<string, number> = {};
    const departments: Record<string, string> = {};
    const lines = u.courseStaff.map((s) => {
      // Co-enseignement : seule la part convenue des heures compte au service de l'intervenant.
      const share = s.coTeaching ? Math.min(1, Math.max(0, s.coTeachingShare)) : 1;
      if (share < 1) coTeaching[s.course.id] = share;
      departments[s.course.id] = deptName.get(s.course.departmentId) ?? "";
      return {
        courseId: s.course.id, code: s.course.code, title: s.course.title,
        hours: { CM: s.hoursCm * share, TD: s.hoursTd * share, TP: s.hoursTp * share, PTUT: s.hoursPtut * share },
      };
    });
    const mine = reductions.filter((r) => r.teacherId === u.id);
    const due = u.teacherProfile?.annualServiceHours ?? null;
    const summary = computeService({ lines, coefficients: settings.hetd.coefficients, due, reductions: mine.reduce((t, r) => t + r.hours, 0), tolerance: settings.hetd.tolerance });
    return {
      teacherId: u.id, name: personName(u), code: u.teacherProfile?.code ?? "", statusLabel: TEACHER_STATUS_LABEL[u.teacherProfile?.status ?? ""] ?? "",
      homeDepartmentId: u.teacherProfile?.homeDepartmentId ?? null,
      due, provisionalLines: u.courseStaff.filter((s) => s.course.status === "BROUILLON" || s.course.status === "A_VALIDER").length,
      reductions: mine.map((r) => ({ id: r.id, kind: r.kind, label: r.label, hours: r.hours })), coTeaching, departments, summary,
    };
  });
  return { scope, settings, services };
}

export interface QualityData {
  scope: Scope;
  issues: (Issue & { courseTitle: string; periodCode: string; level: CourseLevel })[];
  courseCount: number;
  byLevel: Record<CourseLevel, number>;
  rows: MaquetteRow[];
  periods: MaquetteData["periods"];
}

export async function loadQuality(tx: TenantTx, ctx: ServerContext): Promise<QualityData> {
  const { scope, rows, periods } = await loadMaquette(tx, ctx);
  const issues = rows.flatMap((r) =>
    r.issues.map((i) => ({
      code: i.code, severity: i.severity, courseId: r.id, courseCode: r.code, message: i.message, tab: i.tab,
      courseTitle: r.title, periodCode: r.periodCode, level: r.level,
    })),
  );
  const byLevel: Record<CourseLevel, number> = { BROUILLON: 0, A_VALIDER: 0, VALIDEE: 0, VERROUILLEE: 0, HORS_SERVICE: 0 };
  for (const r of rows) byLevel[r.level]++;
  const active = rows.filter((r) => r.level !== "HORS_SERVICE");
  return { scope, issues, courseCount: active.length, byLevel, rows, periods };
}

export { toHetd };
