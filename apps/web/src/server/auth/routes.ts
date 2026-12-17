import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { withOrganization } from "@nexus/db";
import { ROLE_COOKIE, roleInterface } from "@/server/context";
import { COOKIE_SESSION, DUREE_SESSION_S, jetonSession } from "./session";

/** Origine publique de l'application, y compris derrière le proxy inverse de l'hébergeur. */
export function origine(req: NextRequest): string {
  const h = req.headers;
  const hote = h.get("x-forwarded-host") ?? h.get("host") ?? req.nextUrl.host;
  const proto = (h.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")).split(",")[0]!.trim();
  return `${proto}://${hote}`;
}

export const versConnexion = (req: NextRequest, message: string) => NextResponse.redirect(`${origine(req)}/connexion?erreur=${encodeURIComponent(message)}`, 303);

/** Ouvre la session : cookie signé httpOnly, plus le cookie d'affichage du rôle lu par l'interface. */
export async function ouvrirSession(req: NextRequest, userId: string, organizationId: string): Promise<NextResponse> {
  const premier = await withOrganization(organizationId, (tx) =>
    tx.membership.findFirst({ where: { organizationId, userId }, orderBy: { createdAt: "asc" }, select: { role: true } }),
  );
  if (!premier) return versConnexion(req, "Ce compte n’a aucun rôle dans l’établissement.");
  const res = NextResponse.redirect(`${origine(req)}/`, 303);
  const secure = origine(req).startsWith("https");
  res.cookies.set(COOKIE_SESSION, jetonSession(userId, organizationId), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: DUREE_SESSION_S });
  res.cookies.set(ROLE_COOKIE, roleInterface(premier.role), { secure, sameSite: "lax", path: "/", maxAge: DUREE_SESSION_S });
  return res;
}
