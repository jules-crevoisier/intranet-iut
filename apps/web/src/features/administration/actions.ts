"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { TenantTx } from "@nexus/db";
import { getContext, inTenant, type ServerContext } from "@/server/context";
import { ecrireAudit } from "./commun/audit";
import { refus, succes, type EtatAction } from "./commun/etat";
import { chevauchements } from "./calendrier";
import { departementImpose, peutAcceder, type SectionAdmin } from "./droits";
import { planifierDuplication, validerOuverture, type DonneesSource } from "./duplication-annee";
import { chaineVersRacine, dependancesManquantes, libellesModule, modulesOrdonnes, type CleModule } from "./modules-etat";
import { analyserCreneaux, analyserRegles, analyserVocabulaire } from "./parametres";

const roles = ["ETUDIANT", "ENSEIGNANT", "VACATAIRE", "RESPONSABLE_EDT", "RESPONSABLE_FORMATION", "CHEF_DEPARTEMENT", "GESTIONNAIRE", "SECRETARIAT", "DIRECTION", "ADMIN"] as const;
type RoleDb = (typeof roles)[number];

const t = (f: FormData, nom: string) => {
  const v = f.get(nom);
  return typeof v === "string" ? v.trim() : "";
};
const date = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(`${s}T00:00:00Z`) : null);

/** Contrôle de rôle commun : renvoie un refus ou null. */
function garde(ctx: ServerContext, section: SectionAdmin): EtatAction | null {
  return peutAcceder(ctx.role, section) ? null : refus("Votre rôle ne permet pas cette action.");
}

async function executer(section: SectionAdmin, fn: (ctx: ServerContext, tx: TenantTx) => Promise<EtatAction>, chemins: string[]): Promise<EtatAction> {
  const ctx = await getContext();
  const g = garde(ctx, section);
  if (g) return g;
  const r = await inTenant(ctx, (tx) => fn(ctx, tx));
  if (r.ok) for (const c of chemins) revalidatePath(c);
  return r;
}

// ---------------------------------------------------------------- Modules et arbre

export async function basculerModule(scopeId: string, module: string, actif: boolean): Promise<EtatAction> {
  if (!modulesOrdonnes.includes(module as CleModule)) return refus("Module inconnu.");
  const cle = module as CleModule;
  return executer(
    "organisation",
    async (ctx, tx) => {
      const noeuds = await tx.organization.findMany({ where: { organizationId: ctx.organizationId }, select: { id: true, parentId: true, name: true } });
      const noeud = noeuds.find((n) => n.id === scopeId);
      if (!noeud) return refus("Nœud introuvable.");
      const entrees = await tx.organizationModule.findMany({ where: { organizationId: ctx.organizationId }, select: { scopeId: true, module: true, enabled: true } });
      if (actif) {
        const chaine = chaineVersRacine(scopeId, new Map(noeuds.map((n) => [n.id, n.parentId])));
        const manque = dependancesManquantes(chaine, cle, entrees);
        if (manque.length) return refus(`Activation impossible : « ${libellesModule[cle]} » nécessite ${manque.map((m) => `« ${libellesModule[m]} »`).join(" et ")}.`);
      }
      await tx.organizationModule.upsert({
        where: { scopeId_module: { scopeId, module: cle } },
        create: { organizationId: ctx.organizationId, scopeId, module: cle, enabled: actif },
        update: { enabled: actif },
      });
      await ecrireAudit(tx, ctx, actif ? "module.enable" : "module.disable", "OrganizationModule", null, { module: cle, scope: noeud.name });
      return succes(`Module « ${libellesModule[cle]} » ${actif ? "activé" : "désactivé"} pour ${noeud.name}. Aucune donnée n’est supprimée.`);
    },
    ["/administration/organisation", "/administration"],
  );
}

export async function creerNoeud(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const kind = t(f, "kind");
  const code = t(f, "code");
  const nom = t(f, "nom");
  const parentId = t(f, "parentId");
  const erreurs: string[] = [];
  if (kind !== "COMPOSANTE" && kind !== "DEPARTEMENT") erreurs.push("Choisissez le niveau : composante ou département.");
  if (!/^[A-Za-z0-9-]{2,20}$/.test(code)) erreurs.push("Le code comporte 2 à 20 caractères : lettres, chiffres et tirets.");
  if (nom.length < 2 || nom.length > 100) erreurs.push("Le nom comporte entre 2 et 100 caractères.");
  if (!parentId) erreurs.push("Choisissez le nœud parent.");
  if (erreurs.length) return refus("La création n’est pas valide.", erreurs);
  return executer(
    "organisation",
    async (ctx, tx) => {
      const parent = await tx.organization.findFirst({ where: { id: parentId, organizationId: ctx.organizationId, active: true } });
      if (!parent) return refus("Le nœud parent n’existe pas ou est archivé.");
      if ((kind === "COMPOSANTE") !== (parent.kind === "ETABLISSEMENT") || parent.kind === "DEPARTEMENT")
        return refus(kind === "COMPOSANTE" ? "Une composante se rattache à l’établissement." : "Un département se rattache à une composante.");
      if (await tx.organization.findFirst({ where: { organizationId: ctx.organizationId, code } })) return refus(`Le code « ${code} » est déjà utilisé.`);
      const n = await tx.organization.create({ data: { organizationId: ctx.organizationId, parentId, kind: kind as "COMPOSANTE" | "DEPARTEMENT", code, name: nom } });
      await ecrireAudit(tx, ctx, "organization.create", "Organization", n.id, { kind, code, nom });
      return succes(`« ${nom} » créé sous ${parent.name}. Activez ses modules dans le tableau ci-dessous.`);
    },
    ["/administration/organisation", "/administration"],
  );
}

export async function archiverNoeud(id: string, actif: boolean): Promise<EtatAction> {
  return executer(
    "organisation",
    async (ctx, tx) => {
      const n = await tx.organization.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!n) return refus("Nœud introuvable.");
      if (n.kind === "ETABLISSEMENT") return refus("L’établissement ne peut pas être archivé.");
      if (!actif) {
        const enfants = await tx.organization.count({ where: { organizationId: ctx.organizationId, parentId: id, active: true } });
        if (enfants > 0) return refus(`Archivage refusé : ${enfants} sous-niveau(x) actif(s). Archivez-les d’abord.`);
      }
      await tx.organization.update({ where: { id }, data: { active: actif } });
      await ecrireAudit(tx, ctx, actif ? "organization.restore" : "organization.archive", "Organization", id, { code: n.code });
      return succes(`« ${n.name} » ${actif ? "réactivé" : "archivé"}. Ses données sont conservées.`);
    },
    ["/administration/organisation", "/administration"],
  );
}

// ---------------------------------------------------------------- Paramètres

export async function enregistrerParametre(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const cle = t(f, "cle");
  let valeur: unknown;
  let erreurs: string[] = [];
  if (cle === "timeSlots") ({ valeur, erreurs } = analyserCreneaux(String(f.get("valeur") ?? "")));
  else if (cle === "vocabulary") ({ valeur, erreurs } = analyserVocabulaire(String(f.get("valeur") ?? "")));
  else if (cle === "rules") ({ valeur, erreurs } = analyserRegles(Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]))));
  else return refus("Paramètre inconnu.");
  if (erreurs.length || valeur === undefined) return refus("Le paramètre n’est pas valide.", erreurs);
  return executer(
    "parametres",
    async (ctx, tx) => {
      const scopeId = ctx.organizationId;
      const avant = await tx.organizationSetting.findUnique({ where: { scopeId_key: { scopeId, key: cle } } });
      await tx.organizationSetting.upsert({
        where: { scopeId_key: { scopeId, key: cle } },
        create: { organizationId: ctx.organizationId, scopeId, key: cle, value: valeur as object },
        update: { value: valeur as object },
      });
      await ecrireAudit(tx, ctx, "setting.update", "OrganizationSetting", null, { cle, avant: avant?.value ?? null, apres: valeur as object });
      return succes("Paramètre enregistré pour l’établissement.");
    },
    ["/administration/parametres"],
  );
}

// ---------------------------------------------------------------- Années

export async function ouvrirAnnee(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const sourceId = t(f, "sourceId");
  const cible = { label: t(f, "label"), startsOn: date(t(f, "debut")) ?? new Date(NaN), endsOn: date(t(f, "fin")) ?? new Date(NaN) };
  const options = { periodes: f.get("periodes") === "on", calendrier: f.get("calendrier") === "on", groupes: f.get("groupes") === "on", maquette: f.get("maquette") === "on" };
  return executer(
    "annees",
    async (ctx, tx) => {
      const annees = await tx.academicYear.findMany({ where: { organizationId: ctx.organizationId } });
      const source = annees.find((a) => a.id === sourceId);
      if (!source) return refus("Choisissez l’année source.");
      const erreurs = validerOuverture({ id: source.id, startsOn: source.startsOn }, cible, options, annees);
      if (erreurs.length) return refus("L’ouverture n’est pas possible.", erreurs);

      const where = { organizationId: ctx.organizationId, academicYearId: source.id };
      const periodes = await tx.period.findMany({ where });
      const [evenements, groupes, matieres] = await Promise.all([
        tx.calendarEvent.findMany({ where }),
        tx.group.findMany({ where }),
        tx.course.findMany({ where }),
      ]);
      const ues = await tx.teachingUnit.findMany({ where: { organizationId: ctx.organizationId, periodId: { in: periodes.map((p) => p.id) } } });
      const coefficients = await tx.courseCoefficient.findMany({ where: { organizationId: ctx.organizationId, courseId: { in: matieres.map((m) => m.id) } } });
      const donnees: DonneesSource = {
        annee: { id: source.id, label: source.label, startsOn: source.startsOn, endsOn: source.endsOn },
        periodes: periodes.map((p) => ({ id: p.id, code: p.code, number: p.number, startsOn: p.startsOn, endsOn: p.endsOn })),
        evenements: evenements.map((e) => ({ id: e.id, kind: e.kind, title: e.title, startsOn: e.startsOn, endsOn: e.endsOn, scopeId: e.scopeId, groupId: e.groupId, blocksSessions: e.blocksSessions })),
        groupes: groupes.map((g) => ({ id: g.id, departmentId: g.departmentId, programId: g.programId, parentId: g.parentId, kind: g.kind, name: g.name, capacity: g.capacity })),
        matieres: matieres.map((m) => ({ id: m.id, departmentId: m.departmentId, programId: m.programId, periodId: m.periodId, code: m.code, title: m.title, hoursCm: m.hoursCm, hoursTd: m.hoursTd, hoursTp: m.hoursTp, hoursPtut: m.hoursPtut, sessionMinutes: m.sessionMinutes, groupsTd: m.groupsTd, groupsTp: m.groupsTp })),
        ues: ues.map((u) => ({ id: u.id, programId: u.programId, periodId: u.periodId, competencyId: u.competencyId, code: u.code, name: u.name, ects: u.ects })),
        coefficients: coefficients.map((c) => ({ courseId: c.courseId, teachingUnitId: c.teachingUnitId, coefficient: c.coefficient })),
      };
      const plan = planifierDuplication(donnees, cible, options, randomUUID);
      const org = ctx.organizationId;

      await tx.academicYear.create({ data: { id: plan.annee.id, organizationId: org, label: plan.annee.label, startsOn: plan.annee.startsOn, endsOn: plan.annee.endsOn, current: false } });
      await tx.period.createMany({ data: plan.periodes.map((p) => ({ ...p, organizationId: org, academicYearId: plan.annee.id })) });
      await tx.group.createMany({ data: plan.groupes.map((g) => ({ ...g, kind: g.kind as "PROMOTION" | "TD" | "TP", organizationId: org, academicYearId: plan.annee.id })) });
      await tx.calendarEvent.createMany({ data: plan.evenements.map((e) => ({ ...e, kind: e.kind as "FERIE", organizationId: org, academicYearId: plan.annee.id })) });
      await tx.teachingUnit.createMany({ data: plan.ues.map((u) => ({ ...u, organizationId: org })) });
      await tx.course.createMany({ data: plan.matieres.map((m) => ({ ...m, organizationId: org, academicYearId: plan.annee.id })) });
      await tx.courseCoefficient.createMany({ data: plan.coefficients.map((c) => ({ ...c, organizationId: org })) });
      await ecrireAudit(tx, ctx, "year.open", "AcademicYear", plan.annee.id, { source: source.label, options, crees: plan.rapport.crees, ignores: plan.rapport.ignores.length });

      const crees = Object.entries(plan.rapport.crees).filter(([, n]) => n > 0).map(([k, n]) => `${k} : ${n}`).join(" ; ");
      return {
        ok: true,
        message: `Année « ${plan.annee.label} » ouverte à partir de « ${source.label} ». ${crees || "Aucun élément dupliqué"}.`,
        erreurs: [...plan.rapport.ignores.map((i) => `Non dupliqué : ${i.element}. ${i.motif}`), ...plan.rapport.notes],
      };
    },
    ["/administration/annees", "/administration/calendrier", "/administration/groupes", "/administration"],
  );
}

// ---------------------------------------------------------------- Calendrier

const typesPeriode = ["FERIE", "VACANCES", "FERMETURE", "EXAMEN", "SEMAINE_ENTREPRISE", "AUTRE"] as const;

export async function ajouterPeriode(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const ctx0 = await getContext();
  const kind = t(f, "kind") as (typeof typesPeriode)[number];
  const titre = t(f, "titre");
  const debut = date(t(f, "debut"));
  const fin = date(t(f, "fin"));
  const anneeId = t(f, "anneeId");
  const imposee = departementImpose(ctx0.role, ctx0.scopeId);
  const scopeChoisi = t(f, "scopeId");
  const scopeId = imposee ?? (scopeChoisi && scopeChoisi !== "tous" ? scopeChoisi : null);
  const groupeChoisi = t(f, "groupeId");
  const groupId = groupeChoisi && groupeChoisi !== "aucun" ? groupeChoisi : null;
  const erreurs: string[] = [];
  if (!typesPeriode.includes(kind)) erreurs.push("Choisissez le type de période.");
  if (titre.length < 2 || titre.length > 100) erreurs.push("L’intitulé comporte entre 2 et 100 caractères.");
  if (!debut || !fin) erreurs.push("Les dates de début et de fin sont obligatoires.");
  else if (fin < debut) erreurs.push("La fin doit être postérieure ou égale au début.");
  if (groupId && kind !== "SEMAINE_ENTREPRISE") erreurs.push("Un groupe ne se précise que pour une semaine en entreprise (alternance).");
  if (erreurs.length) return refus("La période n’est pas valide.", erreurs);
  return executer(
    "calendrier",
    async (ctx, tx) => {
      const annee = await tx.academicYear.findFirst({ where: { id: anneeId, organizationId: ctx.organizationId } });
      if (!annee) return refus("Année introuvable.");
      if (debut! < annee.startsOn || fin! > annee.endsOn) return refus(`La période doit rester dans l’année ${annee.label}.`);
      const existantes = await tx.calendarEvent.findMany({ where: { organizationId: ctx.organizationId, academicYearId: annee.id } });
      const conflits = chevauchements({ kind, title: titre, startsOn: debut!, endsOn: fin!, scopeId, groupId }, existantes.map((e) => ({ id: e.id, kind: e.kind, title: e.title, startsOn: e.startsOn, endsOn: e.endsOn, scopeId: e.scopeId, groupId: e.groupId })));
      if (conflits.length) return refus(`Enregistrement refusé : « ${titre} » chevauche ${conflits.map((c) => `« ${c.title} »`).join(", ")} (même type et même portée).`);
      const e = await tx.calendarEvent.create({
        data: { organizationId: ctx.organizationId, academicYearId: annee.id, scopeId, kind, title: titre, startsOn: debut!, endsOn: fin!, groupId, blocksSessions: kind !== "SEMAINE_ENTREPRISE" },
      });
      await ecrireAudit(tx, ctx, "calendar.create", "CalendarEvent", e.id, { kind, titre, debut: t(f, "debut"), fin: t(f, "fin") });
      return succes(`Période « ${titre} » ajoutée.`);
    },
    ["/administration/calendrier"],
  );
}

export async function supprimerPeriode(id: string): Promise<EtatAction> {
  return executer(
    "calendrier",
    async (ctx, tx) => {
      const e = await tx.calendarEvent.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!e) return refus("Période introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && e.scopeId !== imposee) return refus("Cette période n’appartient pas à votre département.");
      await tx.calendarEvent.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "calendar.delete", "CalendarEvent", id, { titre: e.title, kind: e.kind });
      return succes(`Période « ${e.title} » supprimée.`);
    },
    ["/administration/calendrier"],
  );
}

// ---------------------------------------------------------------- Groupes

export async function creerGroupe(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const kind = t(f, "kind");
  const nom = t(f, "nom");
  const anneeId = t(f, "anneeId");
  const programId = t(f, "programId");
  const parentId = t(f, "parentId");
  const capacite = t(f, "capacite") ? Number(t(f, "capacite")) : null;
  const erreurs: string[] = [];
  if (!["PROMOTION", "TD", "TP"].includes(kind)) erreurs.push("Choisissez le type de groupe.");
  if (nom.length < 1 || nom.length > 40) erreurs.push("Le nom comporte entre 1 et 40 caractères.");
  if (capacite !== null && (!Number.isInteger(capacite) || capacite < 1)) erreurs.push("L’effectif cible est un entier d’au moins 1.");
  if (!programId) erreurs.push("Choisissez le parcours ou le diplôme.");
  if (erreurs.length) return refus("Le groupe n’est pas valide.", erreurs);
  return executer(
    "groupes",
    async (ctx, tx) => {
      const [annee, programme] = await Promise.all([
        tx.academicYear.findFirst({ where: { id: anneeId, organizationId: ctx.organizationId } }),
        tx.program.findFirst({ where: { id: programId, organizationId: ctx.organizationId } }),
      ]);
      if (!annee || !programme) return refus("Année ou parcours introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && programme.departmentId !== imposee) return refus("Ce parcours n’appartient pas à votre département.");
      let parent = null;
      if (kind !== "PROMOTION") {
        parent = parentId && parentId !== "aucun" ? await tx.group.findFirst({ where: { id: parentId, organizationId: ctx.organizationId, academicYearId: annee.id } }) : null;
        const attendu = kind === "TD" ? "PROMOTION" : "TD";
        if (!parent || parent.kind !== attendu) return refus(`Un groupe ${kind === "TD" ? "de TD" : "de TP"} se rattache à ${kind === "TD" ? "une promotion" : "un groupe de TD"}.`);
        if (parent.programId !== programme.id) return refus("Le groupe parent appartient à un autre parcours.");
      }
      if (await tx.group.findFirst({ where: { academicYearId: annee.id, programId, name: nom } })) return refus(`Un groupe « ${nom} » existe déjà dans ce parcours pour cette année.`);
      const g = await tx.group.create({
        data: { organizationId: ctx.organizationId, departmentId: programme.departmentId, academicYearId: annee.id, programId, parentId: parent?.id ?? null, kind: kind as "PROMOTION" | "TD" | "TP", name: nom, capacity: capacite },
      });
      await ecrireAudit(tx, ctx, "group.create", "Group", g.id, { nom, kind, annee: annee.label });
      return succes(`Groupe « ${nom} » créé.`);
    },
    ["/administration/groupes"],
  );
}

export async function supprimerGroupe(id: string): Promise<EtatAction> {
  return executer(
    "groupes",
    async (ctx, tx) => {
      const g = await tx.group.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!g) return refus("Groupe introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && g.departmentId !== imposee) return refus("Ce groupe n’appartient pas à votre département.");
      const [inscrits, enfants, seances] = await Promise.all([
        tx.enrollmentGroup.count({ where: { organizationId: ctx.organizationId, groupId: id } }),
        tx.group.count({ where: { organizationId: ctx.organizationId, parentId: id } }),
        tx.sessionGroup.count({ where: { organizationId: ctx.organizationId, groupId: id } }),
      ]);
      if (inscrits || enfants || seances)
        return refus(`Suppression refusée : ${inscrits} inscrit(s), ${enfants} sous-groupe(s) et ${seances} séance(s) y sont rattachés.`);
      await tx.group.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "group.delete", "Group", id, { nom: g.name });
      return succes(`Groupe « ${g.name} » supprimé.`);
    },
    ["/administration/groupes"],
  );
}

// ---------------------------------------------------------------- Salles

const typesSalle = ["AMPHI", "SALLE_TD", "SALLE_INFO", "LABO", "STUDIO", "AUTRE"] as const;

export async function enregistrerSalle(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const code = t(f, "code");
  const nom = t(f, "nom");
  const type = t(f, "type") as (typeof typesSalle)[number];
  const capacite = Number(t(f, "capacite"));
  const batiment = t(f, "batiment") || null;
  const equipements = t(f, "equipements").split(",").map((e) => e.trim().toLowerCase().replace(/\s+/g, "-")).filter(Boolean);
  const pmr = f.get("pmr") === "on";
  const proprietaire = t(f, "proprietaire");
  const partages = f.getAll("partages").map(String);
  const erreurs: string[] = [];
  if (code.length < 1 || code.length > 12) erreurs.push("Le code comporte de 1 à 12 caractères.");
  if (nom.length < 2) erreurs.push("Le nom est obligatoire.");
  if (!typesSalle.includes(type)) erreurs.push("Choisissez le type de salle.");
  if (!Number.isInteger(capacite) || capacite < 1) erreurs.push("La capacité est un entier d’au moins 1.");
  if (erreurs.length) return refus("La salle n’est pas valide.", erreurs);
  return executer(
    "salles",
    async (ctx, tx) => {
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      const prop = imposee ?? (proprietaire && proprietaire !== "aucun" ? proprietaire : null);
      const departements = new Set<string>([...partages, ...(prop ? [prop] : [])]);
      const valides = await tx.organization.findMany({ where: { organizationId: ctx.organizationId, kind: "DEPARTEMENT", id: { in: [...departements] } }, select: { id: true } });
      if (valides.length !== departements.size) return refus("Un département choisi n’existe pas.");
      const doublon = await tx.room.findFirst({ where: { organizationId: ctx.organizationId, code, ...(id ? { id: { not: id } } : {}) } });
      if (doublon) return refus(`Le code « ${code} » est déjà utilisé par la salle « ${doublon.name} ».`);
      if (id && imposee) {
        const lien = await tx.roomDepartment.findFirst({ where: { roomId: id, departmentId: imposee } });
        if (!lien) return refus("Cette salle n’est pas rattachée à votre département.");
      }
      const donnees = { code, name: nom, building: batiment, capacity: capacite, type, equipment: equipements, accessiblePmr: pmr };
      const salle = id
        ? await tx.room.update({ where: { id }, data: donnees })
        : await tx.room.create({ data: { ...donnees, organizationId: ctx.organizationId } });
      // Un responsable EDT ne retire pas les départements qu'il ne pilote pas.
      if (!imposee) await tx.roomDepartment.deleteMany({ where: { roomId: salle.id } });
      for (const dep of departements) {
        await tx.roomDepartment.upsert({
          where: { roomId_departmentId: { roomId: salle.id, departmentId: dep } },
          create: { organizationId: ctx.organizationId, roomId: salle.id, departmentId: dep, owner: dep === prop },
          update: { owner: dep === prop },
        });
      }
      await ecrireAudit(tx, ctx, id ? "room.update" : "room.create", "Room", salle.id, { code, capacite, type });
      return succes(`Salle ${code} ${id ? "modifiée" : "créée"}.`);
    },
    ["/administration/salles", "/salles"],
  );
}

export async function basculerSalle(id: string, active: boolean): Promise<EtatAction> {
  return executer(
    "salles",
    async (ctx, tx) => {
      const s = await tx.room.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { departments: true } });
      if (!s) return refus("Salle introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && !s.departments.some((d) => d.departmentId === imposee)) return refus("Cette salle n’est pas rattachée à votre département.");
      if (!active) {
        const futures = await tx.roomBooking.count({ where: { organizationId: ctx.organizationId, roomId: id, status: { in: ["DEMANDEE", "CONFIRMEE"] }, endsAt: { gt: new Date() } } });
        if (futures > 0) return refus(`Archivage refusé : ${futures} réservation(s) à venir. Annulez-les ou déplacez-les d’abord.`);
      }
      await tx.room.update({ where: { id }, data: { active } });
      await ecrireAudit(tx, ctx, active ? "room.restore" : "room.archive", "Room", id, { code: s.code });
      return succes(`Salle ${s.code} ${active ? "réactivée" : "archivée"}. Son historique est conservé.`);
    },
    ["/administration/salles", "/salles"],
  );
}

// ---------------------------------------------------------------- Personnes

export async function ajouterRattachement(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const userId = t(f, "userId");
  const scopeId = t(f, "scopeId");
  const role = t(f, "role") as RoleDb;
  if (!roles.includes(role)) return refus("Choisissez un rôle.");
  if (!scopeId) return refus("Choisissez le nœud de rattachement.");
  return executer(
    "personnes",
    async (ctx, tx) => {
      const [u, n] = await Promise.all([
        tx.user.findFirst({ where: { id: userId, organizationId: ctx.organizationId } }),
        tx.organization.findFirst({ where: { id: scopeId, organizationId: ctx.organizationId, active: true } }),
      ]);
      if (!u || !n) return refus("Personne ou nœud introuvable.");
      if (await tx.membership.findUnique({ where: { userId_scopeId_role: { userId, scopeId, role } } })) return refus("Ce rattachement existe déjà.");
      await tx.membership.create({ data: { organizationId: ctx.organizationId, userId, scopeId, role } });
      await ecrireAudit(tx, ctx, "membership.add", "Membership", null, { userId, scope: n.name, role });
      return succes(`Rattachement ajouté : ${n.name}, rôle ${role}.`);
    },
    ["/administration/personnes"],
  );
}

export async function retirerRattachement(id: string): Promise<EtatAction> {
  return executer(
    "personnes",
    async (ctx, tx) => {
      const m = await tx.membership.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { scope: { select: { name: true } } } });
      if (!m) return refus("Rattachement introuvable.");
      const restants = await tx.membership.count({ where: { organizationId: ctx.organizationId, userId: m.userId } });
      if (restants <= 1) return refus("Une personne conserve au moins un rattachement : archivez-la plutôt.");
      if (m.userId === ctx.userId && m.role === "ADMIN") return refus("Vous ne pouvez pas retirer votre propre rôle d’administrateur.");
      await tx.membership.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "membership.remove", "Membership", id, { userId: m.userId, scope: m.scope.name, role: m.role });
      return succes("Rattachement retiré.");
    },
    ["/administration/personnes"],
  );
}

export async function basculerPersonne(id: string, active: boolean): Promise<EtatAction> {
  return executer(
    "personnes",
    async (ctx, tx) => {
      if (id === ctx.userId) return refus("Vous ne pouvez pas archiver votre propre compte.");
      const u = await tx.user.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!u) return refus("Personne introuvable.");
      await tx.user.update({ where: { id }, data: { active } });
      await ecrireAudit(tx, ctx, active ? "user.restore" : "user.archive", "User", id);
      return succes(`Compte ${active ? "réactivé" : "archivé"}.`);
    },
    ["/administration/personnes"],
  );
}
