import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { can } from "../lib/permissions";
import { personName, type CourseLevel } from "../lib/labels";
import { checkCourse, type Issue } from "../lib/quality";
import { findCycle, orderViolations } from "../lib/progression";
import { qualityInput } from "./courses";
import { loadScope } from "./scope";

export interface CourseDetail {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  departmentName: string;
  programCode: string;
  programName: string;
  periodCode: string;
  yearLabel: string;
  level: CourseLevel;
  /** Circuit de validation de la fiche (Course.submittedAt, validatedAt, lockedAt, statusComment). */
  circuit: { submittedAt: string | null; validatedAt: string | null; lockedAt: string | null; comment: string | null };
  period: { startsOn: string; endsOn: string };
  hours: { CM: number; TD: number; TP: number; PTUT: number };
  sessionMinutes: number;
  groupsTd: number;
  groupsTp: number;
  coefficients: { teachingUnitId: string; code: string; name: string; competency: string | null; coefficient: number | null }[];
  staff: { teacherId: string; name: string; lead: boolean; coTeaching: boolean; coTeachingShare: number; hours: { CM: number; TD: number; TP: number; PTUT: number }; groupsTd: number; groupsTp: number; otherDepartment: string | null }[];
  directory: { id: string; name: string; code: string; department: string | null; otherDepartment: boolean }[];
  progression: { id: string; position: number; kind: string; durationMinutes: number; title: string; isEvaluation: boolean; evaluationKind: string | null; prerequisites: { depId: string; itemId: string; label: string }[] }[];
  progressionWarnings: { cycle: string[] | null; order: { itemTitle: string; prerequisiteTitle: string }[] };
  requirements: { id: string; sessionKind: string | null; roomType: string | null; equipment: string[]; material: string[]; note: string | null }[];
  wishes: { id: string; kind: string; weekday: number | null; startMinute: number | null; endMinute: number | null; weight: number; note: string | null; author: string | null }[];
  evaluations: EvaluationView[];
  /** Séances d'évaluation prévues dans la progression (pour confronter aux évaluations créées). */
  plannedEvaluationItems: { id: string; position: number; title: string; evaluationKind: string | null }[];
  groups: { id: string; name: string }[];
  /** Prochaines séances publiées de la matière, avec leur salle et le matériel déclaré. */
  upcomingSessions: SessionView[];
  issues: Issue[];
  perms: {
    isLead: boolean;
    edit: boolean;
    distribute: boolean;
    submit: boolean;
    validate: boolean;
    lock: boolean;
    unlock: boolean;
    logistics: boolean;
    requestReopen: boolean;
    evaluate: boolean;
    reason: string | null;
  };
}

export interface EvaluationView {
  id: string;
  title: string;
  kind: string;
  date: string | null;
  weight: number;
  maxScore: number;
  groupId: string | null;
  groupName: string | null;
  published: boolean;
  gradeCount: number;
  makeUpCount: number;
}

export interface SessionView {
  id: string;
  kind: string;
  startsAt: string;
  endsAt: string;
  progressionItemId: string | null;
  room: { id: string; label: string } | null;
  needs: { id: string; category: string; deadline: string; quantityPerStudent: number }[];
}

export async function loadCourseDetail(tx: TenantTx, ctx: ServerContext, id: string): Promise<CourseDetail | null> {
  const scope = await loadScope(tx, ctx);
  const course = await tx.course.findFirst({
    where: { id, organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds } },
    include: {
      program: { select: { code: true, name: true, id: true } },
      academicYear: { select: { label: true } },
      period: { select: { code: true, id: true, startsOn: true, endsOn: true } },
      coefficients: { select: { teachingUnitId: true, coefficient: true } },
      staff: { include: { teacher: { select: { id: true, firstName: true, lastName: true, teacherProfile: { select: { homeDepartmentId: true } } } } } },
      progression: { orderBy: { position: "asc" }, include: { prerequisites: { include: { prerequisite: { select: { title: true, position: true } } } } } },
      requirements: { orderBy: { createdAt: "asc" } },
      wishes: { orderBy: { createdAt: "asc" }, include: { user: { select: { firstName: true, lastName: true } } } },
    },
  });
  if (!course) return null;
  const dept = await tx.organization.findFirst({ where: { id: course.departmentId, organizationId: ctx.organizationId }, select: { name: true } });
  const deptNames = new Map((await tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT" }, select: { id: true, name: true } })).map((d) => [d.id, d.name]));

  const now = new Date();
  const programIds = [course.programId, ...(await parentProgram(tx, ctx, course.programId))];
  const [units, teachers, evaluations, groups, sessions] = await Promise.all([
    tx.teachingUnit.findMany({
      where: { organizationId: ctx.organizationId, programId: { in: programIds }, periodId: course.periodId },
      select: { id: true, code: true, name: true, competency: { select: { code: true, name: true } } },
      orderBy: { code: "asc" },
    }),
    tx.user.findMany({
      where: { organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } },
      select: { id: true, firstName: true, lastName: true, teacherProfile: { select: { code: true, homeDepartmentId: true } } },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    tx.evaluation.findMany({
      where: { courseId: id, organizationId: ctx.organizationId },
      orderBy: [{ date: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      include: { group: { select: { name: true } }, _count: { select: { grades: true, makeUps: true } } },
    }),
    tx.group.findMany({
      where: { organizationId: ctx.organizationId, academicYearId: course.academicYearId, programId: { in: programIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    tx.session.findMany({
      where: { courseId: id, organizationId: ctx.organizationId, status: "PUBLIEE", startsAt: { gte: now } },
      orderBy: { startsAt: "asc" },
      take: 12,
      select: {
        id: true, kind: true, startsAt: true, endsAt: true, progressionItemId: true,
        room: { select: { id: true, code: true, name: true } },
        equipmentNeeds: { select: { id: true, quantityPerStudent: true, deadline: true, category: { select: { name: true } } } },
      },
    }),
  ]);

  const coeffBy = new Map(course.coefficients.map((c) => [c.teachingUnitId, c.coefficient]));
  const level: CourseLevel = course.status;
  const isLead = course.staff.some((s) => s.teacherId === ctx.userId && s.lead);
  const role = ctx.dbRole;
  const locked = level === "VERROUILLEE";
  const inactive = level === "HORS_SERVICE";
  // Un enseignant ne modifie sa fiche qu'en brouillon ; les valideurs jusqu'au verrouillage.
  const teacherEdit = can.editCourse(role, isLead) && !can.validate(role) && level === "BROUILLON";
  const validatorEdit = can.validate(role) && !locked && !inactive;
  const edit = teacherEdit || validatorEdit;
  let reason: string | null = null;
  if (locked) reason = "Cette matière est verrouillée par le responsable de l’emploi du temps : les champs sont en lecture seule.";
  else if (inactive) reason = "Cette matière est hors service : elle n’est plus modifiable.";
  else if (!edit && level === "A_VALIDER") reason = "La fiche a été soumise : elle est en lecture seule jusqu’à la décision du responsable de formation.";
  else if (!edit && can.isTeacher(role) && !isLead) reason = "Vous n’êtes pas responsable de cette matière : la fiche est en lecture seule.";

  const items = course.progression;
  const deps = items.flatMap((i) => i.prerequisites.map((p) => ({ itemId: i.id, prerequisiteId: p.prerequisiteId })));
  const issues = checkCourse(qualityInput(course));
  return {
    id: course.id, code: course.code, title: course.title,
    departmentId: course.departmentId, departmentName: dept?.name ?? "",
    programCode: course.program.code, programName: course.program.name, periodCode: course.period.code, yearLabel: course.academicYear.label,
    level,
    circuit: { submittedAt: course.submittedAt?.toISOString() ?? null, validatedAt: course.validatedAt?.toISOString() ?? null, lockedAt: course.lockedAt?.toISOString() ?? null, comment: course.statusComment },
    period: { startsOn: course.period.startsOn.toISOString().slice(0, 10), endsOn: course.period.endsOn.toISOString().slice(0, 10) },
    hours: { CM: course.hoursCm, TD: course.hoursTd, TP: course.hoursTp, PTUT: course.hoursPtut },
    sessionMinutes: course.sessionMinutes, groupsTd: course.groupsTd, groupsTp: course.groupsTp,
    coefficients: units.map((u) => ({ teachingUnitId: u.id, code: u.code, name: u.name, competency: u.competency ? `${u.competency.code} – ${u.competency.name}` : null, coefficient: coeffBy.get(u.id) ?? null })),
    staff: course.staff
      .map((s) => {
        const home = s.teacher.teacherProfile?.homeDepartmentId ?? null;
        return {
          teacherId: s.teacherId, name: personName(s.teacher), lead: s.lead, coTeaching: s.coTeaching, coTeachingShare: s.coTeachingShare,
          hours: { CM: s.hoursCm, TD: s.hoursTd, TP: s.hoursTp, PTUT: s.hoursPtut }, groupsTd: s.groupsTd, groupsTp: s.groupsTp,
          otherDepartment: home && home !== course.departmentId ? (deptNames.get(home) ?? null) : null,
        };
      })
      .sort((a, b) => Number(b.lead) - Number(a.lead) || a.name.localeCompare(b.name, "fr")),
    directory: teachers.map((t) => {
      const home = t.teacherProfile?.homeDepartmentId ?? null;
      return { id: t.id, name: personName(t), code: t.teacherProfile?.code ?? "", department: home ? (deptNames.get(home) ?? null) : null, otherDepartment: !!home && home !== course.departmentId };
    }),
    progression: items.map((i) => ({
      id: i.id, position: i.position, kind: i.kind, durationMinutes: i.durationMinutes, title: i.title, isEvaluation: i.isEvaluation, evaluationKind: i.evaluationKind,
      prerequisites: i.prerequisites.map((p) => ({ depId: p.id, itemId: p.prerequisiteId, label: `${p.prerequisite.position}. ${p.prerequisite.title}` })),
    })),
    progressionWarnings: {
      cycle: findCycle(deps),
      order: orderViolations(items, deps).map((d) => ({ itemTitle: items.find((i) => i.id === d.itemId)!.title, prerequisiteTitle: items.find((i) => i.id === d.prerequisiteId)!.title })),
    },
    requirements: course.requirements.map((r) => ({ id: r.id, sessionKind: r.sessionKind, roomType: r.roomType, equipment: r.equipment, material: r.material, note: r.note })),
    wishes: course.wishes.map((w) => ({ id: w.id, kind: w.kind, weekday: w.weekday, startMinute: w.startMinute, endMinute: w.endMinute, weight: w.weight, note: w.note, author: w.user ? personName(w.user) : null })),
    evaluations: evaluations.map((e) => ({
      id: e.id, title: e.title, kind: e.kind, date: e.date ? e.date.toISOString().slice(0, 10) : null, weight: e.weight, maxScore: e.maxScore,
      groupId: e.groupId, groupName: e.group?.name ?? null, published: e.published, gradeCount: e._count.grades, makeUpCount: e._count.makeUps,
    })),
    plannedEvaluationItems: items.filter((i) => i.isEvaluation).map((i) => ({ id: i.id, position: i.position, title: i.title, evaluationKind: i.evaluationKind })),
    groups,
    upcomingSessions: sessions.map((x) => ({
      id: x.id, kind: x.kind, startsAt: x.startsAt.toISOString(), endsAt: x.endsAt.toISOString(), progressionItemId: x.progressionItemId,
      room: x.room ? { id: x.room.id, label: `${x.room.code} – ${x.room.name}` } : null,
      needs: x.equipmentNeeds.map((n) => ({ id: n.id, category: n.category.name, deadline: n.deadline.toISOString(), quantityPerStudent: n.quantityPerStudent })),
    })),
    issues,
    perms: {
      isLead, edit,
      distribute: edit && can.distribute(role, isLead),
      submit: can.submit(role, isLead) && level === "BROUILLON",
      validate: can.validate(role) && level === "A_VALIDER",
      lock: can.lock(role) && level === "VALIDEE",
      unlock: can.unlock(role) && level === "VERROUILLEE",
      logistics: !locked && !inactive && (can.logistics(role) || (can.isTeacher(role) && isLead && level === "BROUILLON")),
      requestReopen: locked && (isLead || can.isTeacher(role)),
      evaluate: edit,
      reason,
    },
  };
}

async function parentProgram(tx: TenantTx, ctx: ServerContext, programId: string): Promise<string[]> {
  const p = await tx.program.findFirst({ where: { id: programId, organizationId: ctx.organizationId }, select: { parentId: true } });
  return p?.parentId ? [p.parentId] : [];
}
