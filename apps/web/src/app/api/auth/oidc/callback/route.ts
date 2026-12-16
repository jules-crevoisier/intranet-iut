import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { lireConfigSso, secretSession } from "@/server/auth/config";
import { lireJeton } from "@/server/auth/jeton";
import { profilDepuisUserinfo, type DecouverteOidc } from "@/server/auth/oidc";
import { origine, ouvrirSession, versConnexion } from "@/server/auth/routes";
import { rapprocher } from "@/server/auth/session";
import { organisationCourante } from "@/server/context";

export async function GET(req: NextRequest) {
  await connection();
  const organizationId = await organisationCourante();
  const cfg = await lireConfigSso(organizationId);
  if (!cfg.oidc) return versConnexion(req, "La connexion OpenID Connect n’est pas configurée pour cet établissement.");
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return versConnexion(req, "Connexion refusée par le fournisseur d’identité.");
  const garde = lireJeton<{ e: string; v: string; exp: number }>(req.cookies.get("nexus-oidc")?.value, secretSession());
  const code = q.get("code");
  if (!garde || !code || q.get("state") !== garde.e) return versConnexion(req, "Session de connexion expirée. Recommencez.");
  try {
    const d = (await (await fetch(`${cfg.oidc.issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(10_000), cache: "no-store" })).json()) as DecouverteOidc;
    const corps = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: `${origine(req)}/api/auth/oidc/callback`, client_id: cfg.oidc.clientId, code_verifier: garde.v });
    if (cfg.oidc.clientSecret) corps.set("client_secret", cfg.oidc.clientSecret);
    const t = (await (await fetch(d.token_endpoint, { method: "POST", body: corps, headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(10_000), cache: "no-store" })).json()) as { access_token?: string };
    if (!t.access_token) return versConnexion(req, "Le fournisseur d’identité a refusé l’échange.");
    const u = (await (await fetch(d.userinfo_endpoint, { headers: { authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(10_000), cache: "no-store" })).json()) as Record<string, unknown>;
    const profil = profilDepuisUserinfo(u);
    if ("erreur" in profil) return versConnexion(req, profil.erreur);
    const r = await rapprocher(organizationId, profil, cfg.creationAuto);
    if (!r.ok) return versConnexion(req, r.message);
    const res = await ouvrirSession(req, r.userId, organizationId);
    res.cookies.delete({ name: "nexus-oidc", path: "/api/auth/oidc" });
    return res;
  } catch {
    return versConnexion(req, "Le fournisseur d’identité ne répond pas.");
  }
}
