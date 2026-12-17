import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { personName } from "../lib/labels";
import { windowState, todayIso, type WindowState } from "../lib/windows";
import { loadScope, type Scope } from "./scope";

export interface WindowView {
  id: string;
  departmentId: string;
  departmentName: string;
  periodId: string;
  periodCode: string;
  opensOn: string;
  closesOn: string;
  lockedAt: string | null;
  lockedByName: string | null;
  state: WindowState;
  /** Enseignants du département, et ceux qui ont soumis au moins une contrainte sur la période. */
  teacherCount: number;
  respondentCount: number;
  nonRespondents: string[];
  counts: { soumises: number; transmises: number; decidees: number; apresVerrouillage: number };
}

export interface WindowsData {
  scope: Scope;
  windows: WindowView[];
  periods: { id: string; code: string }[];
  /** Périmètres sans fenêtre pour une période : proposés à la création. */
  missing: { departmentId: string; departmentName: string; periodId: string; periodCode: string }[];
}

/** Fenêtres de saisie des départements du périmètre, avec taux de participation et liste des enseignants sans réponse. */
export async function loadWindows(tx: TenantTx, ctx: ServerContext): Promise<WindowsData> {
  const scope = await loadScope(tx, ctx);
  if (!scope.year) return { scope, windows: [], periods: [], missing: [] };
  const [periods, rows, memberships, constraints] = await Promise.all([
    tx.period.findMany({ where: { organizationId: ctx.organizationId, academicYearId: scope.year.id }, orderBy: { number: "asc" }, select: { id: true, code: true } }),
    tx.constraintWindow.findMany({
      where: { organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds }, period: { academicYearId: scope.year.id } },
      orderBy: [{ opensOn: "asc" }],
      include: { period: { select: { code: true } } },
    }),
    tx.membership.findMany({
      where: { organizationId: ctx.organizationId, scopeId: { in: scope.departmentIds }, role: { in: ["ENSEIGNANT", "VACATAIRE"] }, user: { active: true } },
      select: { scopeId: true, user: { select: { id: true, firstName: true, lastName: true } } },
    }),
    tx.teacherConstraint.findMany({
      where: { organizationId: ctx.organizationId, departmentId: { in: scope.departmentIds }, status: { not: "BROUILLON" } },
      select: { departmentId: true, periodId: true, teacherId: true, status: true, afterLock: true },
    }),
  ]);
  const lockers = rows.map((r) => r.lockedById).filter((x): x is string => !!x);
  const users = lockers.length ? await tx.user.findMany({ where: { organizationId: ctx.organizationId, id: { in: lockers } }, select: { id: true, firstName: true, lastName: true } }) : [];
  const userName = new Map(users.map((u) => [u.id, personName(u)]));
  const deptName = new Map(scope.departments.map((d) => [d.id, d.name]));
  const today = todayIso();

  const windows = rows.map((w): WindowView => {
    const teachers = new Map(memberships.filter((m) => m.scopeId === w.departmentId).map((m) => [m.user.id, personName(m.user)]));
    const mine = constraints.filter((c) => c.departmentId === w.departmentId && c.periodId === w.periodId);
    const responded = new Set(mine.map((c) => c.teacherId));
    const opensOn = w.opensOn.toISOString().slice(0, 10);
    const closesOn = w.closesOn.toISOString().slice(0, 10);
    const lockedAt = w.lockedAt?.toISOString() ?? null;
    return {
      id: w.id, departmentId: w.departmentId, departmentName: deptName.get(w.departmentId) ?? "", periodId: w.periodId, periodCode: w.period.code,
      opensOn, closesOn, lockedAt, lockedByName: w.lockedById ? (userName.get(w.lockedById) ?? null) : null,
      state: windowState({ opensOn, closesOn, lockedAt }, today),
      teacherCount: teachers.size,
      respondentCount: [...teachers.keys()].filter((id) => responded.has(id)).length,
      nonRespondents: [...teachers].filter(([id]) => !responded.has(id)).map(([, name]) => name).sort((a, b) => a.localeCompare(b, "fr")),
      counts: {
        soumises: mine.filter((c) => c.status === "SOUMISE").length,
        transmises: mine.filter((c) => c.status === "TRANSMISE").length,
        decidees: mine.filter((c) => c.status !== "SOUMISE" && c.status !== "TRANSMISE").length,
        apresVerrouillage: mine.filter((c) => c.afterLock).length,
      },
    };
  });
  const missing = scope.departments.flatMap((d) =>
    periods.filter((p) => !rows.some((w) => w.departmentId === d.id && w.periodId === p.id)).map((p) => ({ departmentId: d.id, departmentName: d.name, periodId: p.id, periodCode: p.code })),
  );
  return { scope, windows, periods, missing };
}

/** Fenêtre applicable à une contrainte (département et période), pour contrôler la saisie. */
export async function findWindow(tx: TenantTx, ctx: ServerContext, departmentId: string, periodId: string | null) {
  if (!periodId) return null;
  const w = await tx.constraintWindow.findFirst({ where: { organizationId: ctx.organizationId, departmentId, periodId } });
  return w ? { opensOn: w.opensOn.toISOString().slice(0, 10), closesOn: w.closesOn.toISOString().slice(0, 10), lockedAt: w.lockedAt?.toISOString() ?? null } : null;
}

export interface WindowStateView {
  id: string;
  departmentId: string;
  periodId: string;
  periodCode: string;
  opensOn: string;
  closesOn: string;
  lockedAt: string | null;
  state: WindowState;
}

/** États des fenêtres du périmètre, sans les chiffres de participation (pour l'enseignant qui saisit). */
export async function loadWindowStates(tx: TenantTx, ctx: ServerContext, departmentIds: string[], yearId: string | null): Promise<WindowStateView[]> {
  if (!yearId) return [];
  const rows = await tx.constraintWindow.findMany({
    where: { organizationId: ctx.organizationId, departmentId: { in: departmentIds }, period: { academicYearId: yearId } },
    orderBy: { opensOn: "asc" },
    include: { period: { select: { code: true } } },
  });
  const today = todayIso();
  return rows.map((w) => {
    const opensOn = w.opensOn.toISOString().slice(0, 10);
    const closesOn = w.closesOn.toISOString().slice(0, 10);
    const lockedAt = w.lockedAt?.toISOString() ?? null;
    return { id: w.id, departmentId: w.departmentId, periodId: w.periodId, periodCode: w.period.code, opensOn, closesOn, lockedAt, state: windowState({ opensOn, closesOn, lockedAt }, today) };
  });
}
