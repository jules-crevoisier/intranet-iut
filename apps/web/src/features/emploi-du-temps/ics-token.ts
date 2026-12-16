import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jeton secret d'un flux ICS : charge utile signée (HMAC SHA-256). La révocation passe par la « génération »
 * (epoch) du flux (modèle IcsFeed) : régénérer un jeton incrémente l'epoch et invalide les anciens liens.
 */
export type IcsKind = "personne" | "groupe" | "salle" | "departement";

export interface IcsTokenPayload {
  /** Établissement (tenant). */
  o: string;
  k: IcsKind;
  /** Identifiant de la personne, du groupe, de la salle ou du département. */
  i: string;
  /** Génération du jeton. */
  e: number;
}

const kinds: readonly string[] = ["personne", "groupe", "salle", "departement"];

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signToken(payload: IcsTokenPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

/** Renvoie la charge utile si la signature est valide, sinon null (le contrôle de génération reste à faire). */
export function verifyToken(token: string, secret: string): IcsTokenPayload | null {
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(body, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<IcsTokenPayload>;
    if (typeof p.o !== "string" || typeof p.i !== "string" || typeof p.e !== "number" || !kinds.includes(String(p.k))) return null;
    return { o: p.o, k: p.k as IcsKind, i: p.i, e: p.e };
  } catch {
    return null;
  }
}

/** Correspondance avec l'énumération IcsFeedKind du schéma. */
export const feedKindOf = {
  personne: "PERSONNE",
  groupe: "GROUPE",
  salle: "SALLE",
  departement: "DEPARTEMENT",
} as const satisfies Record<IcsKind, string>;
