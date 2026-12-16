"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";

export interface EtatNote {
  ok: boolean;
  message: string;
  erreur?: string;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PAR_JOUR = 20;

/** Crée ou modifie une note personnelle posée sur un jour de l'agenda. Visible de son auteur seul. */
export async function enregistrerNote(_prev: EtatNote | null, fd: FormData): Promise<EtatNote> {
  const ctx = await getContext();
  const id = String(fd.get("id") ?? "");
  const jour = String(fd.get("jour") ?? "");
  const texte = String(fd.get("texte") ?? "").trim();
  if (!JOUR.test(jour) || Number.isNaN(Date.parse(jour))) return { ok: false, message: "Jour invalide." };
  if (texte.length < 1) return { ok: false, message: "Corrigez le champ signalé.", erreur: "Écrivez votre note." };
  if (texte.length > 300) return { ok: false, message: "Corrigez le champ signalé.", erreur: "300 caractères au maximum." };
  return inTenant(ctx, async (tx) => {
    if (id) {
      const n = await tx.agendaNote.updateMany({ where: { id, userId: ctx.userId, organizationId: ctx.organizationId }, data: { text: texte } });
      if (n.count === 0) return { ok: false, message: "Note introuvable." };
    } else {
      const deja = await tx.agendaNote.count({ where: { userId: ctx.userId, organizationId: ctx.organizationId, day: jour } });
      if (deja >= MAX_PAR_JOUR) return { ok: false, message: `Vous avez déjà ${MAX_PAR_JOUR} notes ce jour-là.` };
      await tx.agendaNote.create({ data: { organizationId: ctx.organizationId, userId: ctx.userId, day: jour, text: texte } });
    }
    revalidatePath("/emploi-du-temps/mois");
    revalidatePath("/emploi-du-temps/jour");
    return { ok: true, message: id ? "Note modifiée." : "Note ajoutée." };
  });
}

export async function supprimerNote(id: string): Promise<EtatNote> {
  const ctx = await getContext();
  return inTenant(ctx, async (tx) => {
    const n = await tx.agendaNote.deleteMany({ where: { id, userId: ctx.userId, organizationId: ctx.organizationId } });
    if (n.count === 0) return { ok: false, message: "Note introuvable." };
    revalidatePath("/emploi-du-temps/mois");
    revalidatePath("/emploi-du-temps/jour");
    return { ok: true, message: "Note supprimée." };
  });
}
