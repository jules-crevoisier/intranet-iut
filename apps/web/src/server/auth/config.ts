import "server-only";
import { withOrganization } from "@nexus/db";

/** Réglages de connexion, lus sur l'établissement (paramètre `auth.sso`) avec repli sur les variables d'environnement. */
export interface ConfigSso {
  /** « sso » impose une session signée ; « demo » garde le choix de rôle. Toujours piloté par AUTH_MODE. */
  mode: "demo" | "sso";
  cas: { url: string } | null;
  oidc: { issuer: string; clientId: string; clientSecret: string; portees: string } | null;
  creationAuto: boolean;
}

export const CLE_PARAMETRE_SSO = "auth.sso";

export function modeAuth(): "demo" | "sso" {
  return process.env.AUTH_MODE === "sso" ? "sso" : "demo";
}

export function secretSession(): string {
  const s = process.env.AUTH_SECRET ?? "";
  if (modeAuth() === "sso" && s.length < 16) throw new Error("AUTH_SECRET (16 caractères au moins) est requis quand AUTH_MODE=sso.");
  return s;
}

/** HTTPS obligatoire ; HTTP toléré seulement vers la machine locale (essais). */
const urlAcceptee = (u: string) => /^https:\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(u);
const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function lireConfigSso(organizationId: string): Promise<ConfigSso> {
  const reglage = await withOrganization(organizationId, (tx) =>
    tx.organizationSetting.findFirst({ where: { organizationId, key: CLE_PARAMETRE_SSO }, orderBy: { updatedAt: "desc" }, select: { value: true } }),
  ).catch(() => null);
  const v = (reglage?.value ?? {}) as { cas?: { url?: unknown }; oidc?: { issuer?: unknown; clientId?: unknown; portees?: unknown }; creationAuto?: unknown };
  const casUrl = texte(v.cas?.url) || texte(process.env.CAS_URL);
  const issuer = texte(v.oidc?.issuer) || texte(process.env.OIDC_ISSUER);
  const clientId = texte(v.oidc?.clientId) || texte(process.env.OIDC_CLIENT_ID);
  const clientSecret = texte(process.env.OIDC_CLIENT_SECRET);
  return {
    mode: modeAuth(),
    cas: urlAcceptee(casUrl) ? { url: casUrl } : null,
    oidc: urlAcceptee(issuer) && clientId ? { issuer, clientId, clientSecret, portees: texte(v.oidc?.portees) || "openid profile email" } : null,
    creationAuto: typeof v.creationAuto === "boolean" ? v.creationAuto : process.env.SSO_AUTO_CREATE === "1",
  };
}
