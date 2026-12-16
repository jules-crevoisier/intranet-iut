import "server-only";
import { HOME_LAYOUT_KEY } from "@/shell/home-layout";
import { inTenant, type ServerContext } from "./context";

/** Disposition d'accueil enregistrée par la personne (valeur brute : à confronter avec resolveLayout). */
export async function loadSavedHomeLayout(ctx: ServerContext): Promise<unknown> {
  try {
    const row = await inTenant(ctx, (tx) => tx.userPreference.findUnique({ where: { userId_key: { userId: ctx.userId, key: HOME_LAYOUT_KEY } }, select: { value: true } }));
    return row?.value ?? null;
  } catch {
    // La disposition est un confort : en cas d'échec, l'accueil s'affiche avec la disposition par défaut.
    return null;
  }
}
