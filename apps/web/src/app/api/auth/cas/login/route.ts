import { connection } from "next/server";
import { NextResponse, type NextRequest } from "next/server";
import { lireConfigSso } from "@/server/auth/config";
import { urlConnexionCas } from "@/server/auth/cas";
import { origine, versConnexion } from "@/server/auth/routes";
import { organisationCourante } from "@/server/context";

export async function GET(req: NextRequest) {
  await connection();
  const cfg = await lireConfigSso(await organisationCourante());
  if (!cfg.cas) return versConnexion(req, "La connexion CAS n’est pas configurée pour cet établissement.");
  return NextResponse.redirect(urlConnexionCas(cfg.cas.url, `${origine(req)}/api/auth/cas/callback`), 303);
}
