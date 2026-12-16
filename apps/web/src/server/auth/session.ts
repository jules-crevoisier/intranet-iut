import "server-only";
import { withOrganization } from "@nexus/db";
import { type ProfilSso, roleDepuisAffiliation } from "./profil";
import { signerJeton, type ChargeSession } from "./jeton";
import { secretSession } from "./config";

export const COOKIE_SESSION = "nexus-session";
export const DUREE_SESSION_S = 8 * 3600;

export const jetonSession = (userId: string, organizationId: string) =>
  signerJeton({ u: userId, o: organizationId, exp: Math.floor(Date.now() / 1000) + DUREE_SESSION_S } satisfies ChargeSession, secretSession());

export type Rapprochement = { ok: true; userId: string } | { ok: false; message: string };

/**
 * Rattache un profil SSO à un compte : par identifiant du fournisseur, sinon par courriel (comptes créés à l'avance
 * ou importés), sinon création si l'établissement l'autorise et que l'affiliation le permet.
 */
export function rapprocher(organizationId: string, p: ProfilSso, creationAuto: boolean): Promise<Rapprochement> {
  return withOrganization(organizationId, async (tx): Promise<Rapprochement> => {
    let user =
      (await tx.user.findFirst({ where: { organizationId, ssoProvider: p.provider, ssoSubject: p.subject } })) ??
      (await tx.user.findFirst({ where: { organizationId, email: { equals: p.email, mode: "insensitive" } } }));
    if (!user) {
      const role = roleDepuisAffiliation(p.affiliations);
      if (!creationAuto || !role) return { ok: false, message: "Aucun compte ne correspond à votre identité. Contactez l’administrateur de l’établissement." };
      const racine = await tx.organization.findFirst({ where: { organizationId, kind: "ETABLISSEMENT" }, select: { id: true } });
      if (!racine) return { ok: false, message: "Établissement introuvable." };
      user = await tx.user.create({
        data: { organizationId, ssoProvider: p.provider, ssoSubject: p.subject, email: p.email, firstName: p.prenom, lastName: p.nom, memberships: { create: { organizationId, scopeId: racine.id, role } } },
      });
      await tx.auditLog.create({ data: { organizationId, actorId: user.id, action: "user.sso_create", entityType: "User", entityId: user.id, details: { provider: p.provider, role } } });
    }
    if (!user.active) return { ok: false, message: "Ce compte est désactivé." };
    await tx.user.update({ where: { id: user.id }, data: { ssoProvider: p.provider, ssoSubject: p.subject, lastLoginAt: new Date() } });
    return { ok: true, userId: user.id };
  });
}
