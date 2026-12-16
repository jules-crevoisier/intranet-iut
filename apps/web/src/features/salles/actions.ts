"use server";

import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { ecrireAudit } from "@/features/administration/commun/audit";
import { refus, succes, type EtatAction } from "@/features/administration/commun/etat";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { evaluerSerie, trouverConflits, type Creneau, type Occupation } from "./conflits";
import { modeValidation, peutReserver, peutValider, REGLES_PAR_DEFAUT, validerDemande } from "./regles";
import { formaterJour, formaterPlage, parisVersUtc, serieHebdomadaire } from "./temps";

function texte(f: FormData, nom: string): string {
  const v = f.get(nom);
  return typeof v === "string" ? v.trim() : "";
}

async function occupationsAutour(tx: TenantTx, ctx: ServerContext, roomId: string, debut: Date, fin: Date, exclureReservation?: string): Promise<Occupation[]> {
  const [seances, reservations] = await Promise.all([
    tx.session.findMany({
      where: { organizationId: ctx.organizationId, status: "PUBLIEE", roomId, startsAt: { lt: fin }, endsAt: { gt: debut } },
      include: { course: { select: { code: true, title: true } } },
    }),
    tx.roomBooking.findMany({
      where: {
        organizationId: ctx.organizationId,
        roomId,
        status: { in: ["DEMANDEE", "CONFIRMEE"] },
        startsAt: { lt: fin },
        endsAt: { gt: debut },
        ...(exclureReservation ? { id: { not: exclureReservation } } : {}),
      },
    }),
  ]);
  return [
    ...seances.map<Occupation>((s) => ({ id: s.id, salleId: roomId, debut: s.startsAt, fin: s.endsAt, origine: "cours", libelle: `${s.course.code} ${s.course.title}` })),
    ...reservations.map<Occupation>((r) => ({
      id: r.id,
      salleId: roomId,
      debut: r.startsAt,
      fin: r.endsAt,
      origine: r.status === "CONFIRMEE" ? "reservation-validee" : "reservation-attente",
      libelle: r.purpose,
    })),
  ];
}

/** Réservation ponctuelle, éventuellement hebdomadaire (20 occurrences au plus). */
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
    const { erreurs, demande } = validerDemande(brute, { capacite: salle.capacity }, new Date());
    if (!demande) return refus("La demande n’est pas valide.", erreurs);

    const dates = brute.repeterJusquau ? serieHebdomadaire(brute.date, brute.repeterJusquau, REGLES_PAR_DEFAUT.occurrencesMax) : [brute.date];
    const creneaux: Creneau[] = dates.map((d) => ({
      salleId: salle.id,
      debut: parisVersUtc(d, brute.debut)!,
      fin: parisVersUtc(d, brute.fin)!,
    }));
    const premier = creneaux[0]!;
    const dernier = creneaux[creneaux.length - 1]!;
    const occupations = await occupationsAutour(tx, ctx, salle.id, premier.debut, dernier.fin);
    const serie = evaluerSerie(creneaux, occupations);

    if (serie.refusees.length > 0 && (creneaux.length === 1 || !confirmer)) {
      const lignes = serie.refusees.map((r) => {
        const c = r.conflits.find((x) => x.bloquant)!.occupation;
        return `${formaterJour(r.creneau.debut)}, ${formaterPlage(r.creneau.debut, r.creneau.fin)} : salle occupée (${c.libelle}).`;
      });
      if (creneaux.length === 1) {
        const libres = await alternatives(tx, ctx, salle.id, salle.type, demande.effectif, premier.debut, premier.fin);
        if (libres.length) lignes.push(`Salles libres proches : ${libres.join(", ")}.`);
        return refus("Cette salle est occupée sur le créneau demandé.", lignes);
      }
      if (serie.acceptees.length === 0) return refus("Aucune occurrence de la série n’est possible.", lignes);
      return {
        ok: false,
        confirmation: true,
        message: `${serie.refusees.length} occurrence(s) sur ${creneaux.length} en conflit. Confirmez pour réserver les ${serie.acceptees.length} autres.`,
        erreurs: lignes,
      };
    }

    const mem = await tx.membership.findMany({ where: { organizationId: ctx.organizationId, userId: ctx.userId }, select: { scopeId: true } });
    const proprietaire = salle.departments.find((d) => d.owner)?.departmentId ?? null;
    const mode = modeValidation({
      role: ctx.role,
      typeSalle: salle.type,
      departementProprietaire: proprietaire,
      departementsDemandeur: mem.map((m) => m.scopeId),
    });
    const statut = mode === "automatique" ? "CONFIRMEE" : "DEMANDEE";
    await tx.roomBooking.createMany({
      data: serie.acceptees.map((c) => ({
        organizationId: ctx.organizationId,
        roomId: salle.id,
        bookedById: ctx.userId,
        startsAt: c.debut,
        endsAt: c.fin,
        purpose: demande.objet,
        status: statut,
      })),
    });
    await ecrireAudit(tx, ctx, "room.booking.create", "RoomBooking", null, {
      salle: salle.code,
      occurrences: serie.acceptees.length,
      refusees: serie.refusees.length,
      statut,
      effectif: demande.effectif,
    });
    const attente = statut === "DEMANDEE" ? " Elle est en attente de validation par le gestionnaire." : " Elle est validée.";
    return succes(`${serie.acceptees.length} réservation(s) enregistrée(s) pour la salle ${salle.code}.${attente}`);
  });
  if (resultat.ok) revalidatePath("/salles", "layout");
  return resultat;
}

async function alternatives(tx: TenantTx, ctx: ServerContext, exclue: string, type: string, effectif: number, debut: Date, fin: Date): Promise<string[]> {
  const candidates = await tx.room.findMany({
    where: { organizationId: ctx.organizationId, active: true, id: { not: exclue }, capacity: { gte: effectif }, type: type as never },
    orderBy: { capacity: "asc" },
    take: 12,
  });
  const libres: string[] = [];
  for (const c of candidates) {
    const occ = await occupationsAutour(tx, ctx, c.id, debut, fin);
    if (trouverConflits({ salleId: c.id, debut, fin }, occ).every((x) => !x.bloquant)) libres.push(c.code);
    if (libres.length === 2) break;
  }
  return libres;
}

export async function annulerReservation(id: string): Promise<EtatAction> {
  const ctx = await getContext();
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const res = await tx.roomBooking.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: true } });
    if (!res) return refus("Réservation introuvable.");
    if (res.bookedById !== ctx.userId && !peutValider(ctx.role)) return refus("Seul le demandeur ou un gestionnaire peut annuler cette réservation.");
    if (res.status !== "DEMANDEE" && res.status !== "CONFIRMEE") return refus("Cette réservation n’est plus modifiable.");
    if (res.endsAt.getTime() < Date.now()) return refus("Cette réservation est déjà terminée.");
    await tx.roomBooking.update({ where: { id }, data: { status: "ANNULEE" } });
    await ecrireAudit(tx, ctx, "room.booking.cancel", "RoomBooking", id, { salle: res.room.code });
    return succes(`Réservation de la salle ${res.room.code} annulée.`);
  });
  if (r.ok) revalidatePath("/salles", "layout");
  return r;
}

/** Validation ou refus par le gestionnaire (le refus exige un motif, conservé dans le journal d'audit). */
export async function decider(id: string, decision: "valider" | "refuser", motif?: string): Promise<EtatAction> {
  const ctx = await getContext();
  if (!peutValider(ctx.role)) return refus("Vous n’avez pas le droit de valider les réservations.");
  if (decision === "refuser" && (!motif || motif.trim().length < 3)) return refus("Un motif de refus est obligatoire.");
  const r = await inTenant(ctx, async (tx): Promise<EtatAction> => {
    const res = await tx.roomBooking.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: { include: { departments: true } } } });
    if (!res || res.status !== "DEMANDEE") return refus("Cette demande n’est plus en attente.");
    if (ctx.role === "responsable-edt" && !res.room.departments.some((d) => d.departmentId === ctx.scopeId))
      return refus("Cette salle n’appartient pas à votre département : la validation revient au gestionnaire.");
    if (decision === "valider") {
      const occ = await occupationsAutour(tx, ctx, res.roomId, res.startsAt, res.endsAt, id);
      const bloquant = trouverConflits({ salleId: res.roomId, debut: res.startsAt, fin: res.endsAt }, occ).find((c) => c.bloquant);
      if (bloquant) return refus(`Conflit sur ce créneau : ${bloquant.occupation.libelle}. Refusez la demande ou proposez une autre salle.`);
    }
    await tx.roomBooking.update({ where: { id }, data: { status: decision === "valider" ? "CONFIRMEE" : "REFUSEE" } });
    await ecrireAudit(tx, ctx, decision === "valider" ? "room.booking.validate" : "room.booking.refuse", "RoomBooking", id, {
      salle: res.room.code,
      ...(decision === "refuser" ? { motif: motif!.trim() } : {}),
    });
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
