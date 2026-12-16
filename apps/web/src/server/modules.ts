import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { etatModule, chaineVersRacine, type EntreeModule } from "@/features/administration/modules-etat";
import { modules, type ModuleId } from "@/modules/registry";
import { getContext, inTenant, type ServerContext } from "./context";

/**
 * Modules activés en base (OrganizationModule) pour le nœud du contexte courant :
 * un module activé sur un parent vaut pour ses descendants, sauf entrée explicite `enabled = false`.
 * Le registre statique reste la source des libellés, routes et rôles.
 */
export async function enabledModuleIdsFor(ctx: ServerContext): Promise<ModuleId[]> {
  const { orgs, rows } = await inTenant(ctx, async (tx) => ({
    orgs: await tx.organization.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, parentId: true } }),
    rows: await tx.organizationModule.findMany({
      where: { organizationId: ctx.organizationId },
      select: { scopeId: true, module: true, enabled: true },
    }),
  }));
  const parents = new Map(orgs.map((o) => [o.id, o.parentId]));
  const chain = chaineVersRacine(ctx.scopeId, parents);
  const entries: EntreeModule[] = rows;
  return modules
    .filter((m) => m.enabled && (m.dbKeys.length === 0 || m.dbKeys.some((k) => etatModule(chain, k, entries).actif)))
    .map((m) => m.id);
}

/** Identifiants des modules activés pour la requête courante (mémorisé le temps de la requête). */
export const getEnabledModuleIds = cache(async (): Promise<ModuleId[]> => enabledModuleIdsFor(await getContext()));

/**
 * Même résultat pour l'interface, sans jamais lever : si la base ou le contexte est indisponible,
 * `null` signifie « inconnu » et la navigation retombe sur le registre statique.
 */
export async function getEnabledModuleIdsSafe(): Promise<ModuleId[] | null> {
  // Lecture en base (transaction Prisma, identifiants aléatoires) : jamais pendant le prérendu.
  // Hors du try : le signal d'interruption du prérendu ne doit pas être avalé.
  await connection();
  try {
    return await getEnabledModuleIds();
  } catch {
    return null;
  }
}
