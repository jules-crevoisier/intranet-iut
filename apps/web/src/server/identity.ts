import "server-only";
import { connection } from "next/server";
import { roleLabels } from "@/modules/registry";
import { getContext, inTenant } from "./context";

export interface Identity {
  name: string;
  /** Rôle puis rattachement : « Enseignant, département Informatique ». */
  detail: string;
  /** Établissement affiché dans le bandeau : la composante (IUT) sinon l'établissement. */
  campus: string | null;
}

/**
 * Identité de la personne connectée : le compte de démonstration réel du rôle courant (celui dont
 * `getContext().userId` pilote toutes les données), jamais un personnage fixe. `null` si inconnue.
 */
export async function getIdentitySafe(): Promise<Identity | null> {
  await connection();
  try {
    const ctx = await getContext();
    return await inTenant(ctx, async (tx) => {
      const [user, scope, campus] = await Promise.all([
        tx.user.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.userId }, select: { firstName: true, lastName: true } }),
        tx.organization.findFirst({ where: { organizationId: ctx.organizationId, id: ctx.scopeId }, select: { name: true, kind: true } }),
        tx.organization.findFirst({ where: { organizationId: ctx.organizationId, kind: { in: ["COMPOSANTE", "ETABLISSEMENT"] } }, orderBy: { kind: "desc" }, select: { name: true } }),
      ]);
      if (!user) return null;
      const where = scope ? (scope.kind === "DEPARTEMENT" ? `département ${scope.name.replace(/^département\s+/i, "")}` : scope.name) : null;
      return { name: `${user.firstName} ${user.lastName}`, detail: [roleLabels[ctx.role], where].filter(Boolean).join(", "), campus: campus?.name ?? null };
    });
  } catch {
    return null;
  }
}
