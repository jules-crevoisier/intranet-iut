import { connection } from "next/server";
import { NextResponse, type NextRequest } from "next/server";
import { lireConfigSso } from "@/server/auth/config";
import { urlDeconnexionCas } from "@/server/auth/cas";
import { origine } from "@/server/auth/routes";
import { COOKIE_SESSION } from "@/server/auth/session";
import { organisationCourante } from "@/server/context";

/** Ferme la session locale ; si l'utilisateur est passé par un CAS, ferme aussi sa session CAS. */
export async function GET(req: NextRequest) {
  await connection();
  const cfg = await lireConfigSso(await organisationCourante());
  const retour = `${origine(req)}/connexion`;
  const res = NextResponse.redirect(cfg.cas ? urlDeconnexionCas(cfg.cas.url, retour) : retour, 303);
  res.cookies.delete(COOKIE_SESSION);
  return res;
}
