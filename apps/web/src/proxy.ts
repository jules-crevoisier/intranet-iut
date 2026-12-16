import { NextResponse, type NextRequest } from "next/server";

/**
 * En mode SSO (AUTH_MODE=sso), toute page exige le cookie de session ; sa signature est vérifiée par getContext.
 * En mode démonstration, rien ne change.
 */
export function proxy(req: NextRequest) {
  if (process.env.AUTH_MODE !== "sso") return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/connexion" || pathname.startsWith("/api/auth/")) return NextResponse.next();
  if (req.cookies.get("nexus-session")?.value) return NextResponse.next();
  const hote = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "")).split(",")[0]!;
  return NextResponse.redirect(`${proto}://${hote}/connexion`);
}

export const config = { matcher: ["/((?!_next/|favicon.ico|.*\\..*).*)"] };
