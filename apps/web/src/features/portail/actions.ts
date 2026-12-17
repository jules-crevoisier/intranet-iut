"use server";

import { revalidatePath } from "next/cache";
import { ecrireAudit } from "@/features/administration/commun/audit";
import { refus, succes, type EtatAction } from "@/features/administration/commun/etat";
import { peutAcceder } from "@/features/administration/droits";
import { parisParts, parisToInstant } from "@/features/emploi-du-temps/dates";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import type { TenantTx } from "@nexus/db";
import { analyserAnnonce, analyserLien, deplacer, type AnnonceSaisie } from "./validation";

/** Contrôle du rôle côté serveur, puis exécution dans la transaction de l'établissement. */
async function executer(section: "annonces" | "liens", fn: (ctx: ServerContext, tx: TenantTx) => Promise<EtatAction>): Promise<EtatAction> {
  const ctx = await getContext();
  if (!peutAcceder(ctx.role, section)) return refus("Votre rôle ne permet pas cette action.");
  const r = await inTenant(ctx, (tx) => fn(ctx, tx));
  if (r.ok) {
    revalidatePath(`/administration/${section}`);
    revalidatePath("/actualites");
    revalidatePath("/");
  }
  return r;
}

function dates(s: AnnonceSaisie, ancienne?: Date) {
  const auj = parisParts(new Date()).ymd;
  let publishedAt = ancienne ?? new Date();
  if (s.publieLe) {
    // Date inchangée : on garde l'heure d'origine ; sinon 8 h le jour choisi, ou maintenant si c'est aujourd'hui.
    if (!ancienne || parisParts(ancienne).ymd !== s.publieLe) publishedAt = s.publieLe === auj ? new Date() : parisToInstant(s.publieLe, 8 * 60);
  }
  return { publishedAt, expiresAt: s.expireLe ? parisToInstant(s.expireLe, 23 * 60 + 59) : null };
}

async function portee(tx: TenantTx, ctx: ServerContext, scopeId: string | null): Promise<boolean> {
  if (!scopeId) return true;
  return !!(await tx.organization.findFirst({ where: { id: scopeId, organizationId: ctx.organizationId, active: true }, select: { id: true } }));
}

async function groupesValides(tx: TenantTx, ctx: ServerContext, ids: string[]): Promise<boolean> {
  if (!ids.length) return true;
  return (await tx.group.count({ where: { id: { in: ids }, organizationId: ctx.organizationId } })) === ids.length;
}

/** Nombre d'étudiants distincts inscrits à l'un des groupes : affiché avant l'envoi d'une annonce ciblée. */
export async function compterDestinataires(ids: string[]): Promise<number | null> {
  const ctx = await getContext();
  if (!peutAcceder(ctx.role, "annonces")) return null;
  const groupes = ids.filter((g) => typeof g === "string").slice(0, 40);
  if (!groupes.length) return null;
  return inTenant(ctx, async (tx) => {
    const lignes = await tx.enrollmentGroup.findMany({ where: { organizationId: ctx.organizationId, groupId: { in: groupes } }, select: { enrollment: { select: { studentId: true } } } });
    return new Set(lignes.map((l) => l.enrollment.studentId)).size;
  });
}

// ---------------------------------------------------------------- Annonces

export async function creerAnnonce(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const a = analyserAnnonce(f);
  if (!a.ok) return refus("L’annonce n’est pas valide.", a.erreurs);
  const s = a.valeur;
  return executer("annonces", async (ctx, tx) => {
    if (!(await portee(tx, ctx, s.scopeId))) return refus("Le périmètre choisi n’existe pas.");
    if (!(await groupesValides(tx, ctx, s.groupIds))) return refus("Un des groupes ciblés n’existe pas.");
    const n = await tx.announcement.create({
      data: { organizationId: ctx.organizationId, scopeId: s.scopeId, title: s.title, body: s.body, authorLabel: s.authorLabel, audience: s.audience, groupIds: s.groupIds, category: s.category, tags: s.tags, pinned: s.pinned, createdById: ctx.userId, ...dates(s) },
    });
    await ecrireAudit(tx, ctx, "announcement.create", "Announcement", n.id, { title: s.title });
    return succes(`Annonce « ${s.title} » publiée.`);
  });
}

export async function modifierAnnonce(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = String(f.get("id") ?? "");
  const a = analyserAnnonce(f);
  if (!a.ok) return refus("L’annonce n’est pas valide.", a.erreurs);
  const s = a.valeur;
  return executer("annonces", async (ctx, tx) => {
    const ancienne = await tx.announcement.findFirst({ where: { id, organizationId: ctx.organizationId } });
    if (!ancienne) return refus("Annonce introuvable.");
    if (!(await portee(tx, ctx, s.scopeId))) return refus("Le périmètre choisi n’existe pas.");
    if (!(await groupesValides(tx, ctx, s.groupIds))) return refus("Un des groupes ciblés n’existe pas.");
    await tx.announcement.update({
      where: { id },
      data: { scopeId: s.scopeId, title: s.title, body: s.body, authorLabel: s.authorLabel, audience: s.audience, groupIds: s.groupIds, category: s.category, tags: s.tags, pinned: s.pinned, ...dates(s, ancienne.publishedAt) },
    });
    await ecrireAudit(tx, ctx, "announcement.update", "Announcement", id, { title: s.title });
    return succes(`Annonce « ${s.title} » modifiée.`);
  });
}

export async function epinglerAnnonce(id: string, epinglee: boolean): Promise<EtatAction> {
  return executer("annonces", async (ctx, tx) => {
    const n = await tx.announcement.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { title: true } });
    if (!n) return refus("Annonce introuvable.");
    await tx.announcement.update({ where: { id }, data: { pinned: epinglee } });
    await ecrireAudit(tx, ctx, epinglee ? "announcement.pin" : "announcement.unpin", "Announcement", id, { title: n.title });
    return succes(epinglee ? `« ${n.title} » est épinglée en tête des annonces.` : `« ${n.title} » n’est plus épinglée.`);
  });
}

export async function supprimerAnnonce(id: string): Promise<EtatAction> {
  return executer("annonces", async (ctx, tx) => {
    const n = await tx.announcement.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { title: true } });
    if (!n) return refus("Annonce introuvable.");
    await tx.announcement.delete({ where: { id } });
    await ecrireAudit(tx, ctx, "announcement.delete", "Announcement", id, { title: n.title });
    return succes(`Annonce « ${n.title} » supprimée.`);
  });
}

// ---------------------------------------------------------------- Liens rapides

export async function creerLien(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const a = analyserLien(f);
  if (!a.ok) return refus("Le lien n’est pas valide.", a.erreurs);
  const s = a.valeur;
  return executer("liens", async (ctx, tx) => {
    const dernier = await tx.quickLink.findFirst({ where: { organizationId: ctx.organizationId }, orderBy: { position: "desc" }, select: { position: true } });
    const n = await tx.quickLink.create({ data: { organizationId: ctx.organizationId, ...s, position: (dernier?.position ?? -1) + 1 } });
    await ecrireAudit(tx, ctx, "quicklink.create", "QuickLink", n.id, { label: s.label });
    return succes(`Lien « ${s.label} » ajouté en fin de liste.`);
  });
}

export async function modifierLien(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = String(f.get("id") ?? "");
  const a = analyserLien(f);
  if (!a.ok) return refus("Le lien n’est pas valide.", a.erreurs);
  const s = a.valeur;
  return executer("liens", async (ctx, tx) => {
    if (!(await tx.quickLink.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true } }))) return refus("Lien introuvable.");
    await tx.quickLink.update({ where: { id }, data: s });
    await ecrireAudit(tx, ctx, "quicklink.update", "QuickLink", id, { label: s.label });
    return succes(`Lien « ${s.label} » modifié.`);
  });
}

export async function deplacerLien(id: string, sens: "haut" | "bas"): Promise<EtatAction> {
  return executer("liens", async (ctx, tx) => {
    const liens = await tx.quickLink.findMany({ where: { organizationId: ctx.organizationId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, label: true } });
    const cible = liens.find((l) => l.id === id);
    if (!cible) return refus("Lien introuvable.");
    const ordre = deplacer(
      liens.map((l) => l.id),
      id,
      sens,
    );
    await Promise.all(ordre.map((lid, position) => tx.quickLink.update({ where: { id: lid }, data: { position } })));
    return succes(`« ${cible.label} » déplacé en position ${ordre.indexOf(id) + 1} sur ${ordre.length}.`);
  });
}

export async function supprimerLien(id: string): Promise<EtatAction> {
  return executer("liens", async (ctx, tx) => {
    const n = await tx.quickLink.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { label: true } });
    if (!n) return refus("Lien introuvable.");
    await tx.quickLink.delete({ where: { id } });
    await ecrireAudit(tx, ctx, "quicklink.delete", "QuickLink", id, { label: n.label });
    return succes(`Lien « ${n.label} » supprimé.`);
  });
}
