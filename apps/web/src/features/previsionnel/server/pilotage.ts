import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { can } from "../lib/permissions";
import { loadMaquette, loadServices, type MaquetteData } from "./courses";

export interface Pilotage {
  maquette: MaquetteData;
  byLevel: Record<string, number>;
  /** Échéance de la campagne de saisie des contraintes : la fenêtre ouverte qui ferme en premier. */
  campaign: { periodCode: string; closesOn: string } | null;
  counts: { noLead: number; noProgression: number; volumes: number; servicesOver: number | null; pendingConstraints: number | null; activeCourses: number };
}

export async function loadPilotage(tx: TenantTx, ctx: ServerContext): Promise<Pilotage> {
  const maquette = await loadMaquette(tx, ctx);
  const byLevel: Record<string, number> = { BROUILLON: 0, A_VALIDER: 0, VALIDEE: 0, VERROUILLEE: 0, HORS_SERVICE: 0 };
  for (const r of maquette.rows) byLevel[r.level] = (byLevel[r.level] ?? 0) + 1;
  const withIssue = (...codes: string[]) => maquette.rows.filter((r) => r.issues.some((i) => codes.includes(i.code))).length;
  const servicesOver = can.seeAllServices(ctx.dbRole) ? (await loadServices(tx, ctx)).services.filter((s) => s.summary.state === "sur-service").length : null;
  // Le responsable EDT instruit les demandes soumises, le chef décide celles qui lui sont transmises.
  const pendingConstraints = can.instruct(ctx.dbRole)
    ? await tx.teacherConstraint.count({ where: { organizationId: ctx.organizationId, departmentId: { in: maquette.scope.departmentIds }, status: "SOUMISE" } })
    : can.decideAsChef(ctx.dbRole)
      ? await tx.teacherConstraint.count({ where: { organizationId: ctx.organizationId, departmentId: { in: maquette.scope.departmentIds }, status: "TRANSMISE" } })
      : null;
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const openWindow = can.seeConstraints(ctx.dbRole) || can.isTeacher(ctx.dbRole)
    ? await tx.constraintWindow.findFirst({
        where: { organizationId: ctx.organizationId, departmentId: { in: maquette.scope.departmentIds }, lockedAt: null, opensOn: { lte: today }, closesOn: { gte: today } },
        orderBy: { closesOn: "asc" },
        select: { closesOn: true, period: { select: { code: true } } },
      })
    : null;
  return {
    maquette,
    byLevel,
    campaign: openWindow ? { periodCode: openWindow.period.code, closesOn: openWindow.closesOn.toISOString().slice(0, 10) } : null,
    counts: {
      noLead: withIssue("NO_LEAD"),
      noProgression: withIssue("NO_PROGRESSION"),
      volumes: withIssue("STAFF_VOLUME", "PROGRESSION_VOLUME", "NO_VOLUME"),
      servicesOver,
      pendingConstraints,
      activeCourses: maquette.rows.filter((r) => r.level !== "HORS_SERVICE").length,
    },
  };
}
