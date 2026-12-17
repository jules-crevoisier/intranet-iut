"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { ecrireAudit } from "@/features/administration/commun/audit";
import { refus, succes, type EtatAction } from "@/features/administration/commun/etat";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { evaluerSerie, libellesOrigine, trouverConflits, type Creneau, type Occupation } from "./conflits";
import { lireOccupations } from "./occupations";
import { CLE_REGLES_SALLES, modeValidation, normaliserRegles, peutReserver, peutValider, peutValiderSalle, validerDemande } from "./regles";
import { formaterJour, formaterPlage, parisVersUtc, serieHebdomadaire } from "./temps";
import { compter } from "@/lib/pluriel";

function texte(f: FormData, nom: string): string {
  const v = f.get(nom);
  return typeof v === "string" ? v.trim() : "";
}

const decrire = (o: Occupation) => `${libellesOrigine[o.origine]} : ${o.libelle}`;

/** Réservation ponctuelle, éventuellement hebdomadaire (série reliée par RoomBooking.seriesId). */
export async function creerReservation(_prev: EtatAction, formData: FormData): Promise<EtatAction> {
  const ctx = await getContext();
  if (!peutReserver(ctx.role))
    return refus("Un étudiant ne réserve pas en son nom : passez par votre association ou un enseignant porteur du projet.");

  const salleId = texte(formData, "salleId");
  const repeter = texte(formData, "jusquau") !== "";
  const confirmer = formData.get("confirmer") === "1";
  const brute = {
    date: texte(formData, "date"),
    debut: texte(formData, "debut"),
    fin: texte(formData, "fin"),
    objet: texte(formData, "objet"),
    effectif: Number(texte(formData, "effectif")),
    repeterJusquau: repeter ? texte(formData, "jusquau") : undefined,
  };
  if (repeter && !brute.repeterJusquau) return refus("Indiquez la date de fin de la répétition hebdomadaire.");

  const resultat = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const salle = await tx.room.findFirst({
      where: { id: salleId, organizationId: ctx.organizationId, active: true },
      include: { departments: true },
    });
    if (!salle) return refus("Cette salle n’existe pas ou est archivée.");
    const parametre = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId: ctx.organizationId, key: CLE_REGLES_SALLES } } });
    const regles = normaliserRegles(parametre?.value);
    const { erreurs, demande } = validerDemande(brute, { capacite: salle.capacity }, new Date(), regles);
    if (!demande) return refus("La demande n’est pas valide.", erreurs);

    const dates = brute.repeterJusquau ? serieHebdomadaire(brute.date, brute.repeterJusquau, regles.occurrencesMax) : [brute.date];
    const creneaux: Creneau[] = dates.map((d) => ({
      salleId: salle.id,
      debut: parisVersUtc(d, brute.debut)!,
      fin: parisVersUtc(d, brute.fin)!,
    }));
    const premier = creneaux[0]!;
    const dernier = creneaux[creneaux.length - 1]!;
    const occupations = await lireOccupations(tx, ctx.organizationId, premier.debut, dernier.fin, { salleId: salle.id });
    const serie = evaluerSerie(creneaux, occupations);

    if (serie.refusees.length > 0 && (creneaux.length === 1 || !confirmer)) {
      const lignes = serie.refusees.map((r) => {
        const c = r.conflits.find((x) => x.bloquant)!.occupation;
        return `${formaterJour(r.creneau.debut)}, ${formaterPlage(r.creneau.debut, r.creneau.fin)} : salle indisponible (${decrire(c)}).`;
      });
      if (creneaux.length === 1) {
        const libres = await alternatives(tx, ctx, salle.id, salle.type, salle.siteId, demande.effectif, premier.debut, premier.fin);
        if (libres.length) lignes.push(`Salles libres proches : ${libres.join(", ")}.`);
        return refus("Cette salle est indisponible sur le créneau demandé.", lignes);
      }
      if (serie.acceptees.length === 0) return refus("Aucune occurrence de la série n’est possible.", lignes);
      return {
        ok: false,
        confirmation: true,
        message: `${compter(serie.refusees.length, "occurrence")} sur ${creneaux.length} en conflit. Confirmez pour réserver les ${serie.acceptees.length} autres.`,
        erreurs: lignes,
      };
    }

    const mem = await tx.membership.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId }, select: { scopeId: true } });
    const decision = modeValidation({
      role: ctx.role,
      typeSalle: salle.type,
      liens: salle.departments.map((d) => ({ departmentId: d.departmentId, bookingMode: d.bookingMode, priority: d.priority })),
      departementsDemandeur: mem.map((m) => m.scopeId),
      amphiValidationManuelle: regles.amphiValidationManuelle,
    });
    if (decision.mode === "interdite") return refus(decision.motif ?? "Réservation interdite sur cette salle.");
    const statut = decision.mode === "automatique" ? "CONFIRMEE" : "DEMANDEE";
    const serieId = serie.acceptees.length > 1 ? randomUUID() : null;
    const maintenant = new Date();
    await tx.roomBooking.createMany({
      data: serie.acceptees.map((c) => ({
        organizationId: ctx.organizationId,
        roomId: salle.id,
        bookedById: ctx.userId,
        startsAt: c.debut,
        endsAt: c.fin,
        purpose: demande.objet,
        attendance: demande.effectif,
        status: statut,
        seriesId: serieId,
        // Validation par la règle de partage : aucune personne n'a décidé.
        ...(statut === "CONFIRMEE" ? { decidedAt: maintenant } : {}),
      })),
    });
    await ecrireAudit(tx, ctx, "room.booking.create", "RoomBooking", null, {
      salle: salle.code,
      occurrences: serie.acceptees.length,
      refusees: serie.refusees.length,
      statut,
      effectif: demande.effectif,
      serie: serieId,
    });
    const attente = statut === "DEMANDEE" ? ` Elle est en attente de validation${decision.motif ? ` (${decision.motif.replace(/\.$/, "")})` : ""}.` : " Elle est validée.";
    return succes(`${compter(serie.acceptees.length, "réservation enregistrée", "réservations enregistrées")} pour la salle ${salle.code}.${attente}`);
  });
  if (resultat.ok) revalidatePath("/salles", "layout");
  return resultat;
}

async function alternatives(
  tx: TenantTx,
  ctx: ServerContext,
  exclue: string,
  type: string,
  siteId: string | null,
  effectif: number,
  debut: Date,
  fin: Date,
): Promise<string[]> {
  const candidates = await tx.room.findMany({
    where: { organizationId: ctx.organizationId, active: true, id: { not: exclue }, capacity: { gte: effectif }, type: type as never },
    orderBy: { capacity: "asc" },
    take: 24,
  });
  // Même site d'abord : pas de trajet à prévoir.
  candidates.sort((a, b) => Number(b.siteId === siteId) - Number(a.siteId === siteId));
  const occupations = await lireOccupations(tx, ctx.organizationId, debut, fin);
  const libres: string[] = [];
  for (const c of candidates) {
    if (trouverConflits({ salleId: c.id, debut, fin }, occupations).every((x) => !x.bloquant)) libres.push(c.code);
    if (libres.length === 2) break;
  }
  return libres;
}

export async function annulerReservation(id: string): Promise<EtatAction> {
  const ctx = await getContext();
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const res = await tx.roomBooking.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: { include: { departments: true } } } });
    if (!res) return refus("Réservation introuvable.");
    const proprietaire = res.bookedById === ctx.userId;
    if (!proprietaire && !peutValiderSalle(ctx.role, ctx.scopeId, res.room.departments.map((d) => d.departmentId)))
      return refus("Seul le demandeur ou un responsable de la salle peut annuler cette réservation.");
    if (res.status !== "DEMANDEE" && res.status !== "CONFIRMEE") return refus("Cette réservation n’est plus modifiable.");
    if (res.endsAt.getTime() < Date.now()) return refus("Cette réservation est déjà terminée.");
    await tx.roomBooking.update({
      where: { id },
      data: {
        status: "ANNULEE",
        refusalReason: proprietaire ? "Annulée par le demandeur." : "Annulée par la gestion des salles.",
        ...(proprietaire ? {} : { decidedById: ctx.userId, decidedAt: new Date() }),
      },
    });
    await ecrireAudit(tx, ctx, "room.booking.cancel", "RoomBooking", id, { salle: res.room.code });
    return succes(`Réservation de la salle ${res.room.code} annulée.`);
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}

/** Modifie une occurrence : créneau, objet, effectif. Le conflit est recalculé en excluant la réservation elle-même. */
export async function modifierReservation(id: string, _prev: EtatAction, formData: FormData): Promise<EtatAction> {
  const ctx = await getContext();
  const brute = {
    date: texte(formData, "date"),
    debut: texte(formData, "debut"),
    fin: texte(formData, "fin"),
    objet: texte(formData, "objet"),
    effectif: Number(texte(formData, "effectif")),
  };
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const res = await tx.roomBooking.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: { include: { departments: true } } } });
    if (!res) return refus("Réservation introuvable.");
    const proprietaire = res.bookedById === ctx.userId;
    if (!proprietaire && !peutValiderSalle(ctx.role, ctx.scopeId, res.room.departments.map((d) => d.departmentId)))
      return refus("Seul le demandeur ou un responsable de la salle peut modifier cette réservation.");
    if (res.status !== "DEMANDEE" && res.status !== "CONFIRMEE") return refus("Cette réservation n’est plus modifiable.");
    if (res.endsAt.getTime() < Date.now()) return refus("Cette réservation est déjà terminée.");

    const parametre = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId: ctx.organizationId, key: CLE_REGLES_SALLES } } });
    const regles = normaliserRegles(parametre?.value);
    const { erreurs, demande } = validerDemande(brute, { capacite: res.room.capacity }, new Date(), regles);
    if (!demande) return refus("La modification n’est pas valide.", erreurs);

    const creneau: Creneau = { salleId: res.roomId, debut: demande.debut, fin: demande.fin };
    const occupations = await lireOccupations(tx, ctx.organizationId, demande.debut, demande.fin, { salleId: res.roomId, exclureReservation: id });
    const conflit = trouverConflits(creneau, occupations).find((c) => c.bloquant);
    if (conflit) {
      const libres = await alternatives(tx, ctx, res.roomId, res.room.type, res.room.siteId, demande.effectif, demande.debut, demande.fin);
      const lignes = [`${formaterJour(demande.debut)}, ${formaterPlage(demande.debut, demande.fin)} : salle indisponible (${decrire(conflit.occupation)}).`];
      if (libres.length) lignes.push(`Salles libres proches : ${libres.join(", ")}.`);
      return refus("Cette salle est indisponible sur le nouveau créneau.", lignes);
    }

    const creneauChange = demande.debut.getTime() !== res.startsAt.getTime() || demande.fin.getTime() !== res.endsAt.getTime();
    // Le demandeur qui déplace une réservation déjà validée repasse par la règle de validation de la salle.
    let statut = res.status;
    if (proprietaire && creneauChange && res.status === "CONFIRMEE") {
      const mem = await tx.membership.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId }, select: { scopeId: true } });
      const decision = modeValidation({
        role: ctx.role,
        typeSalle: res.room.type,
        liens: res.room.departments.map((d) => ({ departmentId: d.departmentId, bookingMode: d.bookingMode, priority: d.priority })),
        departementsDemandeur: mem.map((m) => m.scopeId),
        amphiValidationManuelle: regles.amphiValidationManuelle,
      });
      if (decision.mode === "interdite") return refus(decision.motif ?? "Réservation interdite sur cette salle.");
      if (decision.mode === "manuelle") statut = "DEMANDEE";
    }
    await tx.roomBooking.update({
      where: { id },
      data: {
        startsAt: demande.debut,
        endsAt: demande.fin,
        purpose: demande.objet,
        attendance: demande.effectif,
        status: statut,
        ...(statut !== res.status ? { decidedAt: null, decidedById: null } : {}),
      },
    });
    await ecrireAudit(tx, ctx, "room.booking.update", "RoomBooking", id, { salle: res.room.code, creneauChange, statut });
    const suite = statut !== res.status ? " Elle repasse en attente de validation." : "";
    return succes(`Réservation de la salle ${res.room.code} modifiée.${suite}`);
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}

/** Annule toutes les occurrences à venir d'une série (RoomBooking.seriesId). */
export async function annulerSerie(serieId: string): Promise<EtatAction> {
  const ctx = await getContext();
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const lignes = await tx.roomBooking.findMany({
      where: { organizationId: ctx.organizationId, seriesId: serieId, status: { in: ["DEMANDEE", "CONFIRMEE"] }, endsAt: { gt: new Date() } },
      include: { room: { include: { departments: true } } },
    });
    if (lignes.length === 0) return refus("Aucune occurrence à venir dans cette série.");
    const permis = lignes.every((l) => l.bookedById === ctx.userId || peutValiderSalle(ctx.role, ctx.scopeId, l.room.departments.map((d) => d.departmentId)));
    if (!permis) return refus("Seul le demandeur ou un responsable de la salle peut annuler cette série.");
    const proprietaire = lignes.every((l) => l.bookedById === ctx.userId);
    await tx.roomBooking.updateMany({
      where: { id: { in: lignes.map((l) => l.id) }, organizationId: ctx.organizationId },
      data: {
        status: "ANNULEE",
        refusalReason: proprietaire ? "Série annulée par le demandeur." : "Série annulée par la gestion des salles.",
        ...(proprietaire ? {} : { decidedById: ctx.userId, decidedAt: new Date() }),
      },
    });
    await ecrireAudit(tx, ctx, "room.booking.cancel-series", "RoomBooking", null, { serie: serieId, occurrences: lignes.length, salle: lignes[0]!.room.code });
    return succes(`${compter(lignes.length, "occurrence à venir annulée", "occurrences à venir annulées")}.`);
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}

/** Validation ou refus (le refus exige un motif, conservé dans RoomBooking.refusalReason). */
export async function decider(id: string, decision: "valider" | "refuser", motif?: string): Promise<EtatAction> {
  const ctx = await getContext();
  if (!peutValider(ctx.role)) return refus("Vous n’avez pas le droit de valider les réservations.");
  if (decision === "refuser" && (!motif || motif.trim().length < 3)) return refus("Un motif de refus est obligatoire.");
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const res = await tx.roomBooking.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: { include: { departments: true } } } });
    if (!res || res.status !== "DEMANDEE") return refus("Cette demande n’est plus en attente.");
    if (!peutValiderSalle(ctx.role, ctx.scopeId, res.room.departments.map((d) => d.departmentId)))
      return refus("Cette salle n’appartient pas à votre département : la validation revient au gestionnaire.");
    if (decision === "valider") {
      const occ = await lireOccupations(tx, ctx.organizationId, res.startsAt, res.endsAt, { salleId: res.roomId, exclureReservation: id });
      const bloquant = trouverConflits({ salleId: res.roomId, debut: res.startsAt, fin: res.endsAt }, occ).find((c) => c.bloquant);
      if (bloquant) return refus(`Conflit sur ce créneau : ${decrire(bloquant.occupation)}. Refusez la demande ou proposez une autre salle.`);
    }
    await tx.roomBooking.update({
      where: { id },
      data: {
        status: decision === "valider" ? "CONFIRMEE" : "REFUSEE",
        decidedById: ctx.userId,
        decidedAt: new Date(),
        refusalReason: decision === "refuser" ? motif!.trim() : null,
      },
    });
    await ecrireAudit(tx, ctx, decision === "valider" ? "room.booking.validate" : "room.booking.refuse", "RoomBooking", id, { salle: res.room.code });
    return succes(decision === "valider" ? "Réservation validée." : "Réservation refusée.");
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}

export async function refuserReservation(id: string, _prev: EtatAction, formData: FormData): Promise<EtatAction> {
  return decider(id, "refuser", texte(formData, "motif"));
}

export async function validerReservation(id: string): Promise<EtatAction> {
  return decider(id, "valider");
}

/** Valide les occurrences en attente d'une série ; celles qui sont en conflit restent en attente. */
export async function validerSerie(serieId: string): Promise<EtatAction> {
  const ctx = await getContext();
  if (!peutValider(ctx.role)) return refus("Vous n’avez pas le droit de valider les réservations.");
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const lignes = await tx.roomBooking.findMany({
      where: { organizationId: ctx.organizationId, seriesId: serieId, status: "DEMANDEE" },
      include: { room: { include: { departments: true } } },
      orderBy: { startsAt: "asc" },
    });
    if (lignes.length === 0) return refus("Aucune occurrence en attente dans cette série.");
    if (!lignes.every((l) => peutValiderSalle(ctx.role, ctx.scopeId, l.room.departments.map((d) => d.departmentId))))
      return refus("Cette salle n’appartient pas à votre département : la validation revient au gestionnaire.");
    const occ = await lireOccupations(tx, ctx.organizationId, lignes[0]!.startsAt, lignes[lignes.length - 1]!.endsAt, { salleId: lignes[0]!.roomId });
    const valides: string[] = [];
    const restantes: string[] = [];
    for (const l of lignes) {
      const bloque = trouverConflits({ salleId: l.roomId, debut: l.startsAt, fin: l.endsAt }, occ.filter((o) => o.id !== l.id)).some((c) => c.bloquant);
      (bloque ? restantes : valides).push(l.id);
    }
    if (valides.length)
      await tx.roomBooking.updateMany({
        where: { id: { in: valides }, organizationId: ctx.organizationId },
        data: { status: "CONFIRMEE", decidedById: ctx.userId, decidedAt: new Date(), refusalReason: null },
      });
    await ecrireAudit(tx, ctx, "room.booking.validate-series", "RoomBooking", null, { serie: serieId, validees: valides.length, enConflit: restantes.length });
    return succes(`${compter(valides.length, "occurrence validée", "occurrences validées")}${restantes.length ? `, ${restantes.length} en conflit à traiter une par une` : ""}.`);
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}
