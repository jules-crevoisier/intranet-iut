import { createHmac, timingSafeEqual } from "node:crypto";

/** Jeton signé (HMAC-SHA256) : `charge.signature`, la charge étant du JSON en base64url. Sans état côté serveur. */
export interface ChargeSession {
  /** Utilisateur. */
  u: string;
  /** Établissement. */
  o: string;
  /** Expiration, en secondes Unix. */
  exp: number;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const signer = (secret: string, charge: string) => createHmac("sha256", secret).update(charge).digest();

export function signerJeton(charge: object, secret: string): string {
  const c = b64(JSON.stringify(charge));
  return `${c}.${b64(signer(secret, c))}`;
}

/** Charge si la signature est valide et le jeton non expiré, sinon null. */
export function lireJeton<T extends { exp: number }>(jeton: string | undefined, secret: string, maintenant = Date.now()): T | null {
  if (!jeton || !secret) return null;
  const [c, s] = jeton.split(".");
  if (!c || !s) return null;
  const attendu = signer(secret, c);
  let fourni: Buffer;
  try {
    fourni = Buffer.from(s, "base64url");
  } catch {
    return null;
  }
  if (fourni.length !== attendu.length || !timingSafeEqual(fourni, attendu)) return null;
  try {
    const charge = JSON.parse(Buffer.from(c, "base64url").toString("utf8")) as T;
    return typeof charge.exp === "number" && charge.exp * 1000 > maintenant ? charge : null;
  } catch {
    return null;
  }
}
