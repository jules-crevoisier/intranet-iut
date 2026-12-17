import "server-only";
import type { TenantTx } from "@nexus/db";
import type { ServerContext } from "@/server/context";

export type ResultatParametre =
  | { statut: "cree" | "modifie"; version: number; avant: unknown }
  | { statut: "inchange"; version: number }
  | { statut: "conflit"; version: number };

const egal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Écrit un paramètre versionné : chaque changement incrémente OrganizationSetting.version et ajoute une SettingRevision
 * (valeur, auteur, note). `versionAttendue` protège contre deux modifications simultanées (conflit si la version a changé).
 */
export async function ecrireParametre(
  tx: TenantTx,
  ctx: ServerContext,
  scopeId: string,
  key: string,
  valeur: unknown,
  options: { note?: string; versionAttendue?: number } = {},
): Promise<ResultatParametre> {
  const note = options.note?.trim() || null;
  const actuel = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId, key } } });
  if (!actuel) {
    const cree = await tx.organizationSetting.create({
      data: { organizationId: ctx.organizationId, scopeId, key, value: valeur as object, version: 1, updatedById: ctx.userId },
    });
    await tx.settingRevision.create({
      data: { organizationId: ctx.organizationId, settingId: cree.id, version: 1, value: valeur as object, authorId: ctx.userId, note: note ?? "Version initiale" },
    });
    return { statut: "cree", version: 1, avant: null };
  }
  if (options.versionAttendue !== undefined && options.versionAttendue !== actuel.version) return { statut: "conflit", version: actuel.version };
  if (egal(actuel.value, valeur)) return { statut: "inchange", version: actuel.version };
  // Paramètre antérieur à l'historique : la valeur courante devient la première révision consultable.
  const existe = await tx.settingRevision.findUnique({ where: { settingId_version: { settingId: actuel.id, version: actuel.version } } });
  if (!existe)
    await tx.settingRevision.create({
      data: { organizationId: ctx.organizationId, settingId: actuel.id, version: actuel.version, value: actuel.value as object, authorId: actuel.updatedById, note: "Valeur d’origine" },
    });
  const version = actuel.version + 1;
  await tx.organizationSetting.update({ where: { id: actuel.id }, data: { value: valeur as object, version, updatedById: ctx.userId } });
  await tx.settingRevision.create({
    data: { organizationId: ctx.organizationId, settingId: actuel.id, version, value: valeur as object, authorId: ctx.userId, note },
  });
  return { statut: "modifie", version, avant: actuel.value };
}
