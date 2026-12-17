"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import type { ResultatAction } from "./actions";
import { auditer, lireVerrouJury, nomComplet } from "./data";
import * as droits from "./permissions";

const ko = (message: string, erreurs?: Record<string, string>): ResultatAction => ({ ok: false, message, erreurs });
const ok = (message: string): ResultatAction => ({ ok: true, message });
const texte = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
const refus = () => ko("Action refusée : votre rôle ne permet pas cette opération.");

/** Convoque un membre au jury ; le président est unique. Impossible une fois le procès-verbal verrouillé. */
export async function ajouterMembreJury(_p: ResultatAction | null, fd: FormData): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  const periodId = texte(fd, "periodId");
  const programId = texte(fd, "programId");
  const userId = texte(fd, "userId");
  const president = fd.get("president") === "on";
  if (!userId) return ko("Choisissez un membre.", { userId: "Choisissez un membre." });
  return inTenant(ctx, async (tx) => {
    if (await lireVerrouJury(tx, ctx.organizationId, periodId, programId)) return ko("Le procès-verbal est verrouillé : la composition ne change plus.");
    const u = await tx.user.findFirst({ where: { id: userId, organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } }, select: { firstName: true, lastName: true } });
    if (!u) return ko("Cet enseignant est introuvable.", { userId: "Introuvable." });
    if (await tx.juryMember.findFirst({ where: { periodId, programId, userId, organizationId: ctx.organizationId } })) return ko(`${nomComplet(u)} est déjà convoqué.`, { userId: "Déjà convoqué." });
    if (president) await tx.juryMember.updateMany({ where: { periodId, programId, organizationId: ctx.organizationId, isPresident: true }, data: { isPresident: false } });
    await tx.juryMember.create({ data: { organizationId: ctx.organizationId, periodId, programId, userId, isPresident: president } });
    await auditer(tx, ctx, "jury.membre.ajout", "Period", periodId, { userId, president });
    revalidatePath("/scolarite/jury");
    return ok(`${nomComplet(u)} est convoqué${president ? " comme président" : ""}.`);
  });
}

export async function retirerMembreJury(memberId: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const m = await tx.juryMember.findFirst({ where: { id: memberId, organizationId: ctx.organizationId } });
    if (!m) return ko("Membre introuvable.");
    if (await lireVerrouJury(tx, ctx.organizationId, m.periodId, m.programId)) return ko("Le procès-verbal est verrouillé : la composition ne change plus.");
    await tx.juryMember.delete({ where: { id: memberId } });
    await auditer(tx, ctx, "jury.membre.retrait", "Period", m.periodId, { userId: m.userId });
    revalidatePath("/scolarite/jury");
    return ok("Membre retiré du jury.");
  });
}

export async function marquerPresenceJury(memberId: string, present: boolean): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.peutSaisirDecisionJury(ctx.dbRole)) return refus();
  return inTenant(ctx, async (tx) => {
    const m = await tx.juryMember.findFirst({ where: { id: memberId, organizationId: ctx.organizationId } });
    if (!m) return ko("Membre introuvable.");
    if (await lireVerrouJury(tx, ctx.organizationId, m.periodId, m.programId)) return ko("Le procès-verbal est verrouillé : la présence est figée.");
    await tx.juryMember.update({ where: { id: memberId }, data: { present } });
    await auditer(tx, ctx, present ? "jury.presence" : "jury.absence", "Period", m.periodId, { userId: m.userId });
    revalidatePath("/scolarite/jury");
    return ok(present ? "Présence enregistrée." : "Absence enregistrée.");
  });
}

