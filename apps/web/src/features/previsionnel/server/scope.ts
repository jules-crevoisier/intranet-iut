import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";
import { parseGrid, type Grid } from "../lib/impact";
import {
  parseCircuitSettings,
  parseHetdSettings,
  SETTING_CIRCUIT,
  SETTING_HETD,
  type CircuitSettings,
  type HetdSettings,
} from "../lib/settings";

export interface DeptRef {
  id: string;
  code: string;
  name: string;
}

export interface Scope {
  departments: DeptRef[];
  departmentIds: string[];
  year: { id: string; label: string; startsOn: Date; endsOn: Date } | null;
}

/** Départements visibles depuis le nœud de rattachement de l'utilisateur, et année universitaire courante. */
export async function loadScope(tx: TenantTx, ctx: ServerContext): Promise<Scope> {
  const nodes = await tx.organization.findMany({
    where: { organizationId: ctx.organizationId, active: true },
    select: { id: true, parentId: true, kind: true, code: true, name: true },
  });
  const byParent = new Map<string, typeof nodes>();
  for (const n of nodes) if (n.parentId) byParent.set(n.parentId, [...(byParent.get(n.parentId) ?? []), n]);
  const seen = new Set<string>();
  const stack = [ctx.scopeId];
  const departments: DeptRef[] = [];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = nodes.find((n) => n.id === id);
    if (node?.kind === "DEPARTEMENT") departments.push({ id: node.id, code: node.code, name: node.name });
    for (const c of byParent.get(id) ?? []) stack.push(c.id);
  }
  departments.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const year =
    (await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId, current: true }, select: { id: true, label: true, startsOn: true, endsOn: true } })) ??
    (await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId }, orderBy: { startsOn: "desc" }, select: { id: true, label: true, startsOn: true, endsOn: true } }));
  return { departments, departmentIds: departments.map((d) => d.id), year };
}

export interface ModuleSettings {
  hetd: HetdSettings;
  circuit: CircuitSettings;
  grid: Grid;
}

/** Réglages du module : le plus proche du nœud de l'utilisateur l'emporte, sinon l'établissement. */
export async function loadSettings(tx: TenantTx, ctx: ServerContext, scope: Scope): Promise<ModuleSettings> {
  const rows = await tx.organizationSetting.findMany({
    where: { organizationId: ctx.organizationId, key: { in: [SETTING_HETD, SETTING_CIRCUIT, "timeSlots"] } },
    select: { scopeId: true, key: true, value: true },
  });
  const pick = (key: string): unknown => {
    const own = rows.find((r) => r.key === key && r.scopeId === ctx.scopeId);
    if (own) return own.value;
    const dept = rows.find((r) => r.key === key && scope.departmentIds.includes(r.scopeId));
    if (dept) return dept.value;
    return rows.find((r) => r.key === key && r.scopeId === ctx.organizationId)?.value;
  };
  return {
    hetd: parseHetdSettings(pick(SETTING_HETD)),
    circuit: parseCircuitSettings(pick(SETTING_CIRCUIT)),
    grid: parseGrid(pick("timeSlots")),
  };
}
