"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@nexus/db";
import { getContext, inTenant } from "@/server/context";
import { HOME_LAYOUT_KEY, parseLayout } from "./home-layout";

export interface SaveResult {
  ok: boolean;
  message: string;
}

/** Enregistre la disposition de l'accueil de la personne connectée (une valeur par personne). */
export async function saveHomeLayout(layout: unknown): Promise<SaveResult> {
  const parsed = parseLayout(layout);
  if (!parsed) return { ok: false, message: "Disposition illisible." };
  const total = parsed.zones.gauche.length + parsed.zones.centre.length + parsed.zones.droite.length + parsed.hidden.length;
  if (total > 40) return { ok: false, message: "Trop de blocs." };
  try {
    const ctx = await getContext();
    const value = JSON.parse(JSON.stringify(parsed)) as Prisma.InputJsonObject;
    await inTenant(ctx, (tx) =>
      tx.userPreference.upsert({
        where: { userId_key: { userId: ctx.userId, key: HOME_LAYOUT_KEY } },
        create: { organizationId: ctx.organizationId, userId: ctx.userId, key: HOME_LAYOUT_KEY, value },
        update: { value },
      }),
    );
    revalidatePath("/");
    return { ok: true, message: "Disposition enregistrée." };
  } catch {
    return { ok: false, message: "La disposition n’a pas pu être enregistrée." };
  }
}

/** Revient à la disposition par défaut du rôle. */
export async function resetHomeLayout(): Promise<SaveResult> {
  try {
    const ctx = await getContext();
    await inTenant(ctx, (tx) => tx.userPreference.deleteMany({ where: { userId: ctx.userId, key: HOME_LAYOUT_KEY } }));
    revalidatePath("/");
    return { ok: true, message: "Disposition par défaut rétablie." };
  } catch {
    return { ok: false, message: "La disposition n’a pas pu être rétablie." };
  }
}
