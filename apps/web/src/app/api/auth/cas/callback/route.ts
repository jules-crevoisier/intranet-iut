import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { lireConfigSso } from "@/server/auth/config";
import { lireReponseCas, urlValidationCas } from "@/server/auth/cas";
import { origine, ouvrirSession, versConnexion } from "@/server/auth/routes";
import { rapprocher } from "@/server/auth/session";
import { organisationCourante } from "@/server/context";

export async function GET(req: NextRequest) {
  await connection();
  const ticket = req.nextUrl.searchParams.get("ticket");
  const organizationId = await organisationCourante();
  const cfg = await lireConfigSso(organizationId);
  if (!cfg.cas) return versConnexion(req, "La connexion CAS n’est pas configurée pour cet établissement.");
  if (!ticket) return versConnexion(req, "Connexion CAS annulée.");
  let xml: string;
  try {
    const r = await fetch(urlValidationCas(cfg.cas.url, `${origine(req)}/api/auth/cas/callback`, ticket), { signal: AbortSignal.timeout(10_000), cache: "no-store" });
    xml = await r.text();
  } catch {
    return versConnexion(req, "Le serveur CAS ne répond pas. Réessayez dans un instant.");
  }
  const lu = lireReponseCas(xml);
  if (!lu.ok) return versConnexion(req, lu.raison);
  const r = await rapprocher(organizationId, lu.profil, cfg.creationAuto);
  if (!r.ok) return versConnexion(req, r.message);
  return ouvrirSession(req, r.userId, organizationId);
}
