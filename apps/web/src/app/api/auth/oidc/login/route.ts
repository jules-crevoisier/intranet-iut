import { connection } from "next/server";
import { NextResponse, type NextRequest } from "next/server";
import { lireConfigSso, secretSession } from "@/server/auth/config";
import { signerJeton } from "@/server/auth/jeton";
import { aleatoire, defiPkce, urlAutorisation, type DecouverteOidc } from "@/server/auth/oidc";
import { origine, versConnexion } from "@/server/auth/routes";
import { organisationCourante } from "@/server/context";

const COOKIE_OIDC = "nexus-oidc";

export async function GET(req: NextRequest) {
  await connection();
  const cfg = await lireConfigSso(await organisationCourante());
  if (!cfg.oidc) return versConnexion(req, "La connexion OpenID Connect n’est pas configurée pour cet établissement.");
  let d: DecouverteOidc;
  try {
    d = (await (await fetch(`${cfg.oidc.issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(10_000), cache: "no-store" })).json()) as DecouverteOidc;
  } catch {
    return versConnexion(req, "Le fournisseur d’identité ne répond pas.");
  }
  if (!d.authorization_endpoint || !d.token_endpoint || !d.userinfo_endpoint) return versConnexion(req, "Configuration du fournisseur d’identité incomplète.");
  const etat = aleatoire(16);
  const verifier = aleatoire(48);
  const res = NextResponse.redirect(urlAutorisation(d, { clientId: cfg.oidc.clientId, redirection: `${origine(req)}/api/auth/oidc/callback`, etat, defi: defiPkce(verifier), portees: cfg.oidc.portees }), 303);
  res.cookies.set(COOKIE_OIDC, signerJeton({ e: etat, v: verifier, exp: Math.floor(Date.now() / 1000) + 600 }, secretSession()), {
    httpOnly: true,
    secure: origine(req).startsWith("https"),
    sameSite: "lax",
    path: "/api/auth/oidc",
    maxAge: 600,
  });
  return res;
}
