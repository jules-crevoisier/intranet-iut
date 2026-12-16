import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { can } from "../lib/permissions";
import { loadMaquette, loadServices, type MaquetteData } from "./courses";

export interface Pilotage {
  maquette: MaquetteData;
  byLevel: Record<string, number>;
  counts: { noLead: number; noProgression: number; volumes: number; servicesOver: number | null; pendingConstraints: number | null; activeCourses: number };
}

export async function loadPilotage(tx: TenantTx, ctx: ServerContext): Promise<Pilotage> {
  const maquette = await loadMaquette(tx, ctx);
  const byLevel: Record<string, number> = { BROUILLON: 0, A_VALIDER: 0, VALIDEE: 0, VERROUILLEE: 0, HORS_SERVICE: 0 };
  for (const r of maquette.rows) byLevel[r.level] = (byLevel[r.level] ?? 0) + 1;
  const withIssue = (...codes: string[]) => maquette.rows.filter((r) => r.issues.some((i) => codes.includes(i.code))).length;
  const servicesOver = can.seeAllServices(ctx.dbRole) ? (await loadServices(tx, ctx)).services.filter((s) => s.summary.state === "sur-service").length : null;
  const pendingConstraints =
    can.instruct(ctx.dbRole) || can.decideAsChef(ctx.dbRole)
      ? await tx.teacherConstraint.count({ where: { organizationId: ctx.organizationId, departmentId: { in: maquette.scope.departmentIds }, status: "SOUMISE" } })
      : null;
  return {
    maquette,
    byLevel,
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
