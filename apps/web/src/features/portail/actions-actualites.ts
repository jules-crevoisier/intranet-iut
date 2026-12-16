"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import { CLE_MOTS_CLES_SUIVIS } from "@/server/portail";

export interface EtatActu {
  ok: boolean;
  message: string;
}

/** « Ça m'intéresse » : bascule la marque d'intérêt de la personne sur une annonce. */
export async function basculerInteret(announcementId: string): Promise<EtatActu & { actif?: boolean }> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const a = await tx.announcement.findFirst({ where: { id: announcementId, organizationId: ctx.organizationId }, select: { id: true } });
    if (!a) return { ok: false, message: "Annonce introuvable." };
    const existe = await tx.announcementInterest.findFirst({ where: { announcementId, userId: ctx.userId, organizationId: ctx.organizationId }, select: { id: true } });
    if (existe) await tx.announcementInterest.delete({ where: { id: existe.id } });
    else await tx.announcementInterest.create({ data: { organizationId: ctx.organizationId, announcementId, userId: ctx.userId } });
    revalidatePath("/actualites");
    revalidatePath("/");
    return { ok: true, actif: !existe, message: existe ? "Marque retirée." : "C’est noté : cette annonce vous intéresse." };
  });
}

/** Suit ou ne suit plus un mot-clé : les annonces qui le portent sont retrouvées dans « Mes sujets ». */
export async function basculerSuiviMotCle(tag: string): Promise<EtatActu & { actif?: boolean }> {
  const ctx = await getContext();
  const mot = tag.trim().toLowerCase();
  if (!mot || mot.length > 24) return { ok: false, message: "Mot-clé invalide." };
  return inTenant(ctx, async (tx) => {
    const ligne = await tx.userPreference.findUnique({ where: { userId_key: { userId: ctx.userId, key: CLE_MOTS_CLES_SUIVIS } }, select: { value: true } });
    const actuels = Array.isArray(ligne?.value) ? (ligne.value as unknown[]).filter((t): t is string => typeof t === "string") : [];
    const suivi = actuels.includes(mot);
    const suivants = suivi ? actuels.filter((t) => t !== mot) : [...actuels, mot].slice(0, 30);
    await tx.userPreference.upsert({
      where: { userId_key: { userId: ctx.userId, key: CLE_MOTS_CLES_SUIVIS } },
      update: { value: suivants },
      create: { organizationId: ctx.organizationId, userId: ctx.userId, key: CLE_MOTS_CLES_SUIVIS, value: suivants },
    });
    revalidatePath("/actualites");
    return { ok: true, actif: !suivi, message: suivi ? `Vous ne suivez plus « ${mot} ».` : `Vous suivez « ${mot} ».` };
  });
}
