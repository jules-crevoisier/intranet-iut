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
import { analyserReglesSalles, CLE_REGLES_SALLES } from "@/features/salles/regles";
import { lireOccupations } from "@/features/salles/occupations";
import { libellesBlocage } from "@/features/salles/libelles";
import { formaterJour, formaterPlage, parisVersUtc } from "@/features/salles/temps";
import { ecrireParametre } from "./commun/parametre-version";
import { analyserConfig, analyserReferenceSecret, connecteurs } from "./integrations";
import { chaineVersRacine, dependancesManquantes, libellesModule, modulesOrdonnes, type CleModule } from "./modules-etat";
import { analyserCreneaux, analyserRegles, analyserVocabulaire } from "./parametres";
import { compter, pluriel } from "@/lib/pluriel";
import { analyserConnexion } from "./connexion-sso";
import { lireAnnuaire, lireRole } from "./import-annuaire";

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
        if (enfants > 0) return refus(`Archivage refusé : ${compter(enfants, "sous-niveau actif", "sous-niveaux actifs")}. Archivez-les d’abord.`);
      }
      await tx.organization.update({ where: { id }, data: { active: actif } });
      await ecrireAudit(tx, ctx, actif ? "organization.restore" : "organization.archive", "Organization", id, { code: n.code });
      return succes(`« ${n.name} » ${actif ? "réactivé" : "archivé"}. Ses données sont conservées.`);
    },
    ["/administration/organisation", "/administration"],
  );
}

// ---------------------------------------------------------------- Paramètres

const libellesParametre: Record<string, string> = {
  timeSlots: "Grille de créneaux",
  vocabulary: "Vocabulaire",
  rules: "Règles de gestion",
  [CLE_REGLES_SALLES]: "Règles de réservation des salles",
};

/** Enregistre un paramètre de l'établissement : chaque changement crée une version consultable (OrganizationSetting.version, SettingRevision). */
export async function enregistrerParametre(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const cle = t(f, "cle");
  const note = t(f, "note").slice(0, 200);
  const versionAttendue = Number.isInteger(Number(t(f, "version"))) && t(f, "version") !== "" ? Number(t(f, "version")) : undefined;
  const brut = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
  let valeur: unknown;
  let erreurs: string[] = [];
  if (cle === "timeSlots") ({ valeur, erreurs } = analyserCreneaux(String(f.get("valeur") ?? "")));
  else if (cle === "vocabulary") ({ valeur, erreurs } = analyserVocabulaire(String(f.get("valeur") ?? "")));
  else if (cle === "rules") ({ valeur, erreurs } = analyserRegles(brut));
  else if (cle === CLE_REGLES_SALLES) ({ valeur, erreurs } = analyserReglesSalles(brut));
  else return refus("Paramètre inconnu.");
  if (erreurs.length || valeur === undefined) return refus("Le paramètre n’est pas valide.", erreurs);
  return executer(
    "parametres",
    async (ctx, tx) => {
      const r = await ecrireParametre(tx, ctx, ctx.organizationId, cle, valeur, { note, versionAttendue });
      if (r.statut === "conflit") return refus(`Ce paramètre a été modifié entre-temps (version ${r.version}). Rechargez la page avant d’enregistrer à nouveau.`);
      if (r.statut === "inchange") return succes("Aucun changement : la valeur est identique à la version en vigueur.");
      await ecrireAudit(tx, ctx, "setting.update", "OrganizationSetting", null, { cle, version: r.version, note: note || null, avant: r.avant, apres: valeur as object });
      return succes(`Paramètre « ${libellesParametre[cle] ?? cle} » enregistré : version ${r.version} pour l’établissement.`);
    },
    ["/administration/parametres", "/salles"],
  );
}

/** Réglages de connexion (CAS, OpenID Connect, création automatique) : paramètre versionné `auth.sso` de l'établissement. */
export async function enregistrerConnexion(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const { valeur, erreurs } = analyserConnexion(Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)])));
  if (!valeur) return { ok: false, message: "Corrigez les champs signalés.", erreurs: Object.values(erreurs) };
  return executer(
    "integrations",
    async (ctx, tx) => {
      const r = await ecrireParametre(tx, ctx, ctx.organizationId, "auth.sso", valeur, { note: "Réglages de connexion" });
      if (r.statut === "inchange") return succes("Aucun changement : ces réglages sont déjà en vigueur.");
      await ecrireAudit(tx, ctx, "setting.update", "OrganizationSetting", null, { cle: "auth.sso", version: r.version, apres: valeur as object });
      return succes(`Réglages de connexion enregistrés (version ${r.version}). Ils s’appliquent à la prochaine connexion.`);
    },
    ["/administration/integrations", "/connexion"],
  );
}

/** Rétablit la valeur d'une ancienne version : elle devient une nouvelle version (l'historique n'est jamais réécrit). */
export async function restaurerParametre(settingId: string, version: number): Promise<EtatAction> {
  return executer(
    "parametres",
    async (ctx, tx) => {
      const p = await tx.organizationSetting.findFirst({ where: { id: settingId, organizationId: ctx.organizationId } });
      if (!p) return refus("Paramètre introuvable.");
      const rev = await tx.settingRevision.findFirst({ where: { settingId, version, organizationId: ctx.organizationId } });
      if (!rev) return refus("Version introuvable.");
      const r = await ecrireParametre(tx, ctx, p.scopeId, p.key, rev.value, { note: `Rétablissement de la version ${version}` });
      if (r.statut === "inchange") return refus("Cette version est déjà celle en vigueur.");
      if (r.statut === "conflit") return refus("Le paramètre a changé entre-temps.");
      await ecrireAudit(tx, ctx, "setting.restore", "OrganizationSetting", settingId, { cle: p.key, restauree: version, version: r.version });
      return succes(`Version ${version} rétablie : elle devient la version ${r.version}.`);
    },
    ["/administration/parametres", "/salles"],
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
        return refus(`Suppression refusée : ${compter(inscrits, "inscrit")}, ${compter(enfants, "sous-groupe")} et ${compter(seances, "séance")} y ${pluriel(inscrits + enfants + seances, "est rattaché", "sont rattachés")}.`);
      await tx.group.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "group.delete", "Group", id, { nom: g.name });
      return succes(`Groupe « ${g.name} » supprimé.`);
    },
    ["/administration/groupes"],
  );
}

// ---------------------------------------------------------------- Salles

const typesSalle = ["AMPHI", "SALLE_TD", "SALLE_INFO", "LABO", "STUDIO", "AUTRE"] as const;

const modesReservation = ["AUTOMATIQUE", "MANUELLE", "INTERDITE"] as const;
type ModeReservation = (typeof modesReservation)[number];

export async function enregistrerSalle(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const code = t(f, "code");
  const nom = t(f, "nom");
  const type = t(f, "type") as (typeof typesSalle)[number];
  const capacite = Number(t(f, "capacite"));
  const batiment = t(f, "batiment") || null;
  const siteChoisi = t(f, "siteId");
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
      const siteId = siteChoisi && siteChoisi !== "aucun" ? siteChoisi : null;
      if (siteId && !(await tx.site.findFirst({ where: { id: siteId, organizationId: ctx.organizationId } }))) return refus("Ce site n’existe pas.");
      const doublon = await tx.room.findFirst({ where: { organizationId: ctx.organizationId, code, ...(id ? { id: { not: id } } : {}) } });
      if (doublon) return refus(`Le code « ${code} » est déjà utilisé par la salle « ${doublon.name} ».`);
      if (id && imposee) {
        const lien = await tx.roomDepartment.findFirst({ where: { roomId: id, departmentId: imposee } });
        if (!lien) return refus("Cette salle n’est pas rattachée à votre département.");
      }
      // Un responsable de département ne modifie pas le site, le propriétaire ni les règles des autres départements.
      const donnees = { code, name: nom, building: batiment, capacity: capacite, type, equipment: equipements, accessiblePmr: pmr, ...(imposee && id ? {} : { siteId }) };
      const salle = id
        ? await tx.room.update({ where: { id }, data: donnees })
        : await tx.room.create({ data: { ...donnees, siteId, organizationId: ctx.organizationId } });
      const avant = new Map((await tx.roomDepartment.findMany({ where: { roomId: salle.id } })).map((l) => [l.departmentId, l]));
      // Un responsable de département ne retire pas les départements qu'il ne pilote pas.
      if (!imposee) await tx.roomDepartment.deleteMany({ where: { roomId: salle.id, departmentId: { notIn: [...departements] } } });
      const changements: string[] = [];
      for (const dep of departements) {
        const brutMode = t(f, `mode_${dep}`);
        const modeSaisi = (modesReservation as readonly string[]).includes(brutMode) ? (brutMode as ModeReservation) : null;
        const prioSaisie = t(f, `priorite_${dep}`);
        const priorite = prioSaisie === "" ? null : Number(prioSaisie);
        if (priorite !== null && (!Number.isInteger(priorite) || priorite < 0 || priorite > 100)) return refus("La priorité est un entier entre 0 et 100.");
        const existant = avant.get(dep);
        const mode = modeSaisi ?? existant?.bookingMode ?? (dep === prop ? "AUTOMATIQUE" : "MANUELLE");
        const prio = priorite ?? existant?.priority ?? 0;
        await tx.roomDepartment.upsert({
          where: { roomId_departmentId: { roomId: salle.id, departmentId: dep } },
          create: { organizationId: ctx.organizationId, roomId: salle.id, departmentId: dep, owner: dep === prop, bookingMode: mode, priority: prio },
          update: { owner: dep === prop, bookingMode: mode, priority: prio },
        });
        if (!existant || existant.bookingMode !== mode || existant.priority !== prio) changements.push(`${dep} : ${existant ? `${existant.bookingMode}/${existant.priority} → ` : ""}${mode}/${prio}`);
      }
      await ecrireAudit(tx, ctx, id ? "room.update" : "room.create", "Room", salle.id, { code, capacite, type, siteId });
      if (changements.length) await ecrireAudit(tx, ctx, "room.sharing.update", "Room", salle.id, { code, regles: changements });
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
        if (futures > 0) return refus(`Archivage refusé : ${compter(futures, "réservation")} à venir. Annulez-les ou déplacez-les d’abord.`);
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

// ---------------------------------------------------------------- Blocages de salles

const typesBlocage = ["TRAVAUX", "MAINTENANCE", "EVENEMENT", "AUTRE"] as const;

/** Bloque une salle : elle n'est plus réservable ni proposée dans les salles libres. Les séances et réservations impactées sont listées. */
export async function creerBlocage(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const salleId = t(f, "salleId");
  const kind = t(f, "kind") as (typeof typesBlocage)[number];
  const motif = t(f, "motif");
  const debut = parisVersUtc(t(f, "dateDebut"), t(f, "heureDebut"));
  const fin = parisVersUtc(t(f, "dateFin"), t(f, "heureFin"));
  const erreurs: string[] = [];
  if (!salleId) erreurs.push("Choisissez la salle.");
  if (!typesBlocage.includes(kind)) erreurs.push("Choisissez le type de blocage.");
  if (motif.length < 5 || motif.length > 200) erreurs.push("Le motif comporte entre 5 et 200 caractères.");
  if (!debut || !fin) erreurs.push("Les dates et heures de début et de fin sont obligatoires.");
  else if (fin.getTime() <= debut.getTime()) erreurs.push("La fin doit être postérieure au début.");
  if (erreurs.length) return refus("Le blocage n’est pas valide.", erreurs);
  return executer(
    "salles",
    async (ctx, tx) => {
      const salle = await tx.room.findFirst({ where: { id: salleId, organizationId: ctx.organizationId }, include: { departments: true } });
      if (!salle) return refus("Salle introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && !salle.departments.some((d) => d.departmentId === imposee)) return refus("Cette salle n’est pas rattachée à votre département.");
      const b = await tx.roomBlock.create({
        data: { organizationId: ctx.organizationId, roomId: salle.id, kind, startsAt: debut!, endsAt: fin!, reason: motif, createdById: ctx.userId },
      });
      const occ = await lireOccupations(tx, ctx.organizationId, debut!, fin!, { salleId: salle.id });
      const seances = occ.filter((o) => o.origine === "cours");
      const reservations = occ.filter((o) => o.origine === "reservation-validee" || o.origine === "reservation-attente");
      await ecrireAudit(tx, ctx, "room.block.create", "RoomBlock", b.id, {
        salle: salle.code,
        kind,
        motif,
        seancesImpactees: seances.map((s) => s.id),
        reservationsImpactees: reservations.length,
      });
      const lignes = [
        ...seances.slice(0, 10).map((s) => `Séance impactée, à signaler au responsable de l’emploi du temps : ${s.libelle}, le ${formaterJour(s.debut)}, ${formaterPlage(s.debut, s.fin)}.`),
        ...(seances.length > 10 ? [`… et ${compter(seances.length - 10, "autre séance", "autres séances")}.`] : []),
        ...reservations.slice(0, 10).map((r) => `Réservation impactée à traiter par le gestionnaire : ${r.libelle}, le ${formaterJour(r.debut)}, ${formaterPlage(r.debut, r.fin)}.`),
      ];
      return {
        ok: true,
        message: `Salle ${salle.code} bloquée (${libellesBlocage[kind]}). ${compter(seances.length, "séance")} et ${compter(reservations.length, "réservation")} ${pluriel(seances.length + reservations.length, "impactée", "impactées")}.`,
        erreurs: lignes,
      };
    },
    ["/administration/salles", "/salles"],
  );
}

/** Lève un blocage : supprimé s'il n'a pas commencé, sinon arrêté maintenant (l'historique reste visible dans le journal). */
export async function leverBlocage(id: string): Promise<EtatAction> {
  return executer(
    "salles",
    async (ctx, tx) => {
      const b = await tx.roomBlock.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { room: { include: { departments: true } } } });
      if (!b) return refus("Blocage introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && !b.room.departments.some((d) => d.departmentId === imposee)) return refus("Cette salle n’est pas rattachée à votre département.");
      const maintenant = new Date();
      if (b.endsAt <= maintenant) return refus("Ce blocage est déjà terminé.");
      if (b.startsAt > maintenant) await tx.roomBlock.delete({ where: { id } });
      else await tx.roomBlock.update({ where: { id }, data: { endsAt: maintenant } });
      await ecrireAudit(tx, ctx, "room.block.lift", "RoomBlock", id, { salle: b.room.code, motif: b.reason });
      return succes(`Blocage de la salle ${b.room.code} levé.`);
    },
    ["/administration/salles", "/salles"],
  );
}

// ---------------------------------------------------------------- Sites et trajets

export async function enregistrerSite(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const code = t(f, "code");
  const nom = t(f, "nom");
  const adresse = t(f, "adresse") || null;
  const erreurs: string[] = [];
  if (!/^[A-Za-z0-9-]{1,12}$/.test(code)) erreurs.push("Le code comporte 1 à 12 caractères : lettres, chiffres et tirets.");
  if (nom.length < 2 || nom.length > 100) erreurs.push("Le nom comporte entre 2 et 100 caractères.");
  if (adresse && adresse.length > 200) erreurs.push("L’adresse comporte 200 caractères au plus.");
  if (erreurs.length) return refus("Le site n’est pas valide.", erreurs);
  return executer(
    "salles",
    async (ctx, tx) => {
      if (departementImpose(ctx.role, ctx.scopeId)) return refus("Les sites sont gérés au niveau de l’établissement.");
      const doublon = await tx.site.findFirst({ where: { organizationId: ctx.organizationId, code, ...(id ? { id: { not: id } } : {}) } });
      if (doublon) return refus(`Le code « ${code} » est déjà utilisé par le site « ${doublon.name} ».`);
      if (id && !(await tx.site.findFirst({ where: { id, organizationId: ctx.organizationId } }))) return refus("Site introuvable.");
      const s = id
        ? await tx.site.update({ where: { id }, data: { code, name: nom, address: adresse } })
        : await tx.site.create({ data: { organizationId: ctx.organizationId, code, name: nom, address: adresse } });
      await ecrireAudit(tx, ctx, id ? "site.update" : "site.create", "Site", s.id, { code, nom });
      return succes(`Site « ${nom} » ${id ? "modifié" : "créé"}.`);
    },
    ["/administration/salles", "/salles"],
  );
}

/** Temps de trajet entre deux sites (une ligne par paire, dans un ordre fixe : le temps vaut dans les deux sens). */
export async function enregistrerTrajet(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const a = t(f, "deId");
  const b = t(f, "versId");
  const minutes = Number(t(f, "minutes"));
  const erreurs: string[] = [];
  if (!a || !b) erreurs.push("Choisissez les deux sites.");
  else if (a === b) erreurs.push("Choisissez deux sites différents.");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240) erreurs.push("Le temps de trajet est un entier de 1 à 240 minutes.");
  if (erreurs.length) return refus("Le trajet n’est pas valide.", erreurs);
  const [fromSiteId, toSiteId] = a < b ? [a, b] : [b, a];
  return executer(
    "salles",
    async (ctx, tx) => {
      if (departementImpose(ctx.role, ctx.scopeId)) return refus("Les trajets sont gérés au niveau de l’établissement.");
      const sites = await tx.site.findMany({ where: { organizationId: ctx.organizationId, id: { in: [a, b] } }, select: { id: true, name: true } });
      if (sites.length !== 2) return refus("Site introuvable.");
      await tx.siteTravel.upsert({
        where: { fromSiteId_toSiteId: { fromSiteId, toSiteId } },
        create: { organizationId: ctx.organizationId, fromSiteId, toSiteId, minutes },
        update: { minutes },
      });
      await ecrireAudit(tx, ctx, "site.travel.update", "SiteTravel", null, { sites: sites.map((s) => s.name), minutes });
      return succes(`Trajet de ${minutes} minutes enregistré entre ${sites.map((s) => s.name).join(" et ")}.`);
    },
    ["/administration/salles", "/salles"],
  );
}

export async function supprimerTrajet(id: string): Promise<EtatAction> {
  return executer(
    "salles",
    async (ctx, tx) => {
      if (departementImpose(ctx.role, ctx.scopeId)) return refus("Les trajets sont gérés au niveau de l’établissement.");
      const v = await tx.siteTravel.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { fromSite: true, toSite: true } });
      if (!v) return refus("Trajet introuvable.");
      await tx.siteTravel.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "site.travel.delete", "SiteTravel", id, { sites: [v.fromSite.name, v.toSite.name] });
      return succes("Trajet supprimé.");
    },
    ["/administration/salles", "/salles"],
  );
}

// ---------------------------------------------------------------- Intégrations

/** Crée un connecteur inactif à partir d'un modèle du catalogue. Aucun secret : la référence se renseigne ensuite. */
export async function creerConnecteur(modeleId: string): Promise<EtatAction> {
  const modele = connecteurs.find((c) => c.id === modeleId);
  if (!modele) return refus("Modèle de connecteur inconnu.");
  return executer(
    "integrations",
    async (ctx, tx) => {
      if (await tx.integrationConnector.findFirst({ where: { organizationId: ctx.organizationId, kind: modele.type, name: modele.nom } })) return refus("Ce connecteur existe déjà.");
      const c = await tx.integrationConnector.create({
        data: { organizationId: ctx.organizationId, kind: modele.type, name: modele.nom, status: "INACTIF", enabled: false, config: {} },
      });
      await ecrireAudit(tx, ctx, "integration.create", "IntegrationConnector", c.id, { nom: modele.nom, type: modele.type });
      return succes(`Connecteur « ${modele.nom} » ajouté. Renseignez sa configuration puis activez-le.`);
    },
    ["/administration/integrations", "/administration"],
  );
}

export async function enregistrerConnecteur(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const actif = f.get("enabled") === "on";
  const config = analyserConfig(String(f.get("config") ?? ""));
  const secret = analyserReferenceSecret(t(f, "secretRef"));
  const erreurs = [...config.erreurs, ...(secret.erreur ? [secret.erreur] : [])];
  if (erreurs.length || !config.valeur) return refus("La configuration n’est pas valide.", erreurs);
  return executer(
    "integrations",
    async (ctx, tx) => {
      const c = await tx.integrationConnector.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!c) return refus("Connecteur introuvable.");
      const modele = connecteurs.find((m) => m.nom === c.name && m.type === c.kind);
      if (actif) {
        const manques: string[] = [];
        if (Object.keys(config.valeur!).length === 0) manques.push("Renseignez au moins un paramètre de configuration.");
        if (modele?.secret && !secret.valeur) manques.push(`Renseignez la référence du secret (${modele.secret.toLowerCase()}).`);
        if (manques.length) return refus("Activation impossible : la configuration est incomplète.", manques);
      }
      const statut = !actif ? "INACTIF" : c.enabled && c.status === "EN_ERREUR" ? "EN_ERREUR" : "ACTIF";
      await tx.integrationConnector.update({
        where: { id },
        data: { config: config.valeur as object, secretRef: secret.valeur, enabled: actif, status: statut, ...(actif ? {} : { lastError: null }) },
      });
      // Journal : noms des paramètres et présence d'une référence, jamais les valeurs ni la référence elle-même.
      await ecrireAudit(tx, ctx, "integration.update", "IntegrationConnector", id, {
        nom: c.name,
        parametres: Object.keys(config.valeur!),
        referenceSecret: secret.valeur !== null,
        actif,
      });
      return succes(`Connecteur « ${c.name} » enregistré${actif ? " et activé" : " (inactif)"}.`);
    },
    ["/administration/integrations", "/administration"],
  );
}

export async function supprimerConnecteur(id: string): Promise<EtatAction> {
  return executer(
    "integrations",
    async (ctx, tx) => {
      const c = await tx.integrationConnector.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!c) return refus("Connecteur introuvable.");
      await tx.integrationConnector.delete({ where: { id } });
      await ecrireAudit(tx, ctx, "integration.delete", "IntegrationConnector", id, { nom: c.name });
      return succes(`Connecteur « ${c.name} » supprimé.`);
    },
    ["/administration/integrations", "/administration"],
  );
}

// ---------------------------------------------------------------- Modification (pages « Modifier »)

/** Renomme un nœud de l'arbre (le code reste le repère stable, modifiable tant qu'il est unique). */
export async function modifierNoeud(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const nom = t(f, "nom");
  const code = t(f, "code");
  const erreurs: string[] = [];
  if (nom.length < 2 || nom.length > 100) erreurs.push("Le nom comporte entre 2 et 100 caractères.");
  if (!/^[A-Za-z0-9-]{2,20}$/.test(code)) erreurs.push("Le code comporte 2 à 20 caractères : lettres, chiffres et tirets.");
  if (erreurs.length) return refus("La modification n’est pas valide.", erreurs);
  return executer(
    "organisation",
    async (ctx, tx) => {
      const n = await tx.organization.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!n) return refus("Nœud introuvable.");
      if (await tx.organization.findFirst({ where: { organizationId: ctx.organizationId, code, id: { not: id } } })) return refus(`Le code « ${code} » est déjà utilisé.`);
      await tx.organization.update({ where: { id }, data: { name: nom, code } });
      await ecrireAudit(tx, ctx, "organization.update", "Organization", id, { avant: { nom: n.name, code: n.code }, apres: { nom, code } });
      return succes(`« ${nom} » mis à jour.`);
    },
    ["/administration/organisation", "/administration"],
  );
}

/** Modifie le libellé, les dates et l'état « en cours » d'une année. Une seule année est en cours à la fois. */
export async function modifierAnnee(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const label = t(f, "label");
  const debut = date(t(f, "debut"));
  const fin = date(t(f, "fin"));
  const courante = f.get("courante") === "on";
  const erreurs: string[] = [];
  if (label.length < 4 || label.length > 30) erreurs.push("Le libellé comporte entre 4 et 30 caractères.");
  if (!debut || !fin) erreurs.push("Les dates de début et de fin sont obligatoires.");
  else if (fin <= debut) erreurs.push("La fin doit être postérieure au début.");
  if (erreurs.length) return refus("La modification n’est pas valide.", erreurs);
  return executer(
    "annees",
    async (ctx, tx) => {
      const a = await tx.academicYear.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!a) return refus("Année introuvable.");
      if (await tx.academicYear.findFirst({ where: { organizationId: ctx.organizationId, label, id: { not: id } } })) return refus(`Une année « ${label} » existe déjà.`);
      const hors = await tx.calendarEvent.count({ where: { organizationId: ctx.organizationId, academicYearId: id, OR: [{ startsOn: { lt: debut! } }, { endsOn: { gt: fin! } }] } });
      if (hors > 0) return refus(`Ces dates laisseraient ${compter(hors, "période du calendrier", "périodes du calendrier")} hors de l’année : modifiez-les d’abord.`);
      if (courante) await tx.academicYear.updateMany({ where: { organizationId: ctx.organizationId, current: true, id: { not: id } }, data: { current: false } });
      await tx.academicYear.update({ where: { id }, data: { label, startsOn: debut!, endsOn: fin!, current: courante } });
      await ecrireAudit(tx, ctx, "year.update", "AcademicYear", id, { avant: { label: a.label, courante: a.current }, apres: { label, courante } });
      return succes(`Année « ${label} » mise à jour.`);
    },
    ["/administration/annees", "/administration/calendrier", "/administration"],
  );
}

/** Modifie une période du calendrier (intitulé, type, dates) en revérifiant les chevauchements. */
export async function modifierPeriode(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const kind = t(f, "kind") as (typeof typesPeriode)[number];
  const titre = t(f, "titre");
  const debut = date(t(f, "debut"));
  const fin = date(t(f, "fin"));
  const erreurs: string[] = [];
  if (!typesPeriode.includes(kind)) erreurs.push("Choisissez le type de période.");
  if (titre.length < 2 || titre.length > 100) erreurs.push("L’intitulé comporte entre 2 et 100 caractères.");
  if (!debut || !fin) erreurs.push("Les dates de début et de fin sont obligatoires.");
  else if (fin < debut) erreurs.push("La fin doit être postérieure ou égale au début.");
  if (erreurs.length) return refus("La période n’est pas valide.", erreurs);
  return executer(
    "calendrier",
    async (ctx, tx) => {
      const e = await tx.calendarEvent.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { academicYear: true } });
      if (!e) return refus("Période introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && e.scopeId !== imposee) return refus("Cette période n’appartient pas à votre département.");
      if (debut! < e.academicYear.startsOn || fin! > e.academicYear.endsOn) return refus(`La période doit rester dans l’année ${e.academicYear.label}.`);
      const autres = await tx.calendarEvent.findMany({ where: { organizationId: ctx.organizationId, academicYearId: e.academicYearId, id: { not: id } } });
      const conflits = chevauchements(
        { kind, title: titre, startsOn: debut!, endsOn: fin!, scopeId: e.scopeId, groupId: e.groupId },
        autres.map((x) => ({ id: x.id, kind: x.kind, title: x.title, startsOn: x.startsOn, endsOn: x.endsOn, scopeId: x.scopeId, groupId: x.groupId })),
      );
      if (conflits.length) return refus(`Enregistrement refusé : « ${titre} » chevauche ${conflits.map((c) => `« ${c.title} »`).join(", ")}.`);
      await tx.calendarEvent.update({ where: { id }, data: { kind, title: titre, startsOn: debut!, endsOn: fin!, blocksSessions: kind !== "SEMAINE_ENTREPRISE" } });
      await ecrireAudit(tx, ctx, "calendar.update", "CalendarEvent", id, { avant: { titre: e.title, kind: e.kind }, apres: { titre, kind } });
      return succes(`Période « ${titre} » mise à jour.`);
    },
    ["/administration/calendrier"],
  );
}

/** Modifie le nom et l'effectif cible d'un groupe (le type et le parent ne changent pas : ils structurent l'arbre). */
export async function modifierGroupe(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const nom = t(f, "nom");
  const capacite = t(f, "capacite") ? Number(t(f, "capacite")) : null;
  const erreurs: string[] = [];
  if (nom.length < 1 || nom.length > 40) erreurs.push("Le nom comporte entre 1 et 40 caractères.");
  if (capacite !== null && (!Number.isInteger(capacite) || capacite < 1)) erreurs.push("L’effectif cible est un entier d’au moins 1.");
  if (erreurs.length) return refus("La modification n’est pas valide.", erreurs);
  return executer(
    "groupes",
    async (ctx, tx) => {
      const g = await tx.group.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!g) return refus("Groupe introuvable.");
      const imposee = departementImpose(ctx.role, ctx.scopeId);
      if (imposee && g.departmentId !== imposee) return refus("Ce groupe n’appartient pas à votre département.");
      if (await tx.group.findFirst({ where: { academicYearId: g.academicYearId, programId: g.programId, name: nom, id: { not: id } } })) return refus(`Un groupe « ${nom} » existe déjà dans ce parcours pour cette année.`);
      await tx.group.update({ where: { id }, data: { name: nom, capacity: capacite } });
      await ecrireAudit(tx, ctx, "group.update", "Group", id, { avant: { nom: g.name, capacite: g.capacity }, apres: { nom, capacite } });
      return succes(`Groupe « ${nom} » mis à jour.`);
    },
    ["/administration/groupes"],
  );
}

const courriel = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Crée un compte manuellement (hors annuaire SSO) : il sera relié à son identité SSO à la première connexion. */
export async function creerPersonne(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const prenom = t(f, "prenom");
  const nom = t(f, "nom");
  const email = t(f, "email").toLowerCase();
  const scopeId = t(f, "scopeId");
  const role = t(f, "role") as RoleDb;
  const erreurs: string[] = [];
  if (prenom.length < 1 || prenom.length > 60) erreurs.push("Le prénom comporte entre 1 et 60 caractères.");
  if (nom.length < 1 || nom.length > 60) erreurs.push("Le nom comporte entre 1 et 60 caractères.");
  if (!courriel.test(email)) erreurs.push("Le courriel n’est pas valide.");
  if (!scopeId) erreurs.push("Choisissez le rattachement.");
  if (!roles.includes(role)) erreurs.push("Choisissez le rôle.");
  if (erreurs.length) return refus("Le compte n’est pas valide.", erreurs);
  return executer(
    "personnes",
    async (ctx, tx) => {
      if (!(await tx.organization.findFirst({ where: { id: scopeId, organizationId: ctx.organizationId, active: true } }))) return refus("Rattachement introuvable.");
      if (await tx.user.findFirst({ where: { organizationId: ctx.organizationId, email } })) return refus(`Un compte existe déjà avec le courriel ${email}.`);
      const u = await tx.user.create({
        data: { organizationId: ctx.organizationId, ssoProvider: "manuel", ssoSubject: email, email, firstName: prenom, lastName: nom, memberships: { create: { organizationId: ctx.organizationId, scopeId, role } } },
      });
      await ecrireAudit(tx, ctx, "user.create", "User", u.id, { role, scopeId });
      return succes(`Compte de ${prenom} ${nom} créé.`);
    },
    ["/administration/personnes"],
  );
}

/**
 * Importe un annuaire (CSV : prénom, nom, courriel, rôle). Premier envoi : contrôle seulement, avec un compte rendu.
 * Second envoi (bouton de confirmation) : création des comptes valides. Les courriels déjà connus sont ignorés.
 */
export async function importerPersonnes(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const scopeId = t(f, "scopeId");
  const roleDefaut = lireRole(t(f, "role"));
  const fichier = f.get("fichier");
  const colle = t(f, "csv");
  const texte = fichier instanceof File && fichier.size > 0 ? await fichier.text() : colle;
  if (!scopeId) return refus("Choisissez le rattachement des comptes importés.");
  if (!texte.trim()) return refus("Collez le contenu du fichier ou choisissez un fichier CSV.");
  if (texte.length > 400_000) return refus("Le fichier est trop volumineux.");
  const { lignes, erreurs } = lireAnnuaire(texte, roleDefaut);
  if (lignes.length === 0) return refus("Aucune ligne valide à importer.", erreurs);
  const confirmer = f.get("confirmer") === "1";
  return executer(
    "personnes",
    async (ctx, tx) => {
      if (!(await tx.organization.findFirst({ where: { id: scopeId, organizationId: ctx.organizationId, active: true } }))) return refus("Rattachement introuvable.");
      const existants = await tx.user.findMany({ where: { organizationId: ctx.organizationId, email: { in: lignes.map((l) => l.email) } }, select: { email: true } });
      const connus = new Set(existants.map((e) => e.email.toLowerCase()));
      const nouvelles = lignes.filter((l) => !connus.has(l.email));
      const ignores = lignes.length - nouvelles.length;
      const resume = `${compter(nouvelles.length, "compte")} à créer, ${compter(ignores, "courriel déjà utilisé", "courriels déjà utilisés")}, ${compter(erreurs.length, "ligne invalide", "lignes invalides")}.`;
      if (!confirmer) {
        if (nouvelles.length === 0) return refus(`Rien à créer. ${resume}`, erreurs);
        return { ok: false, confirmation: true, message: `${resume} Confirmez pour créer ${compter(nouvelles.length, "compte")}.`, erreurs };
      }
      for (const l of nouvelles) {
        await tx.user.create({
          data: { organizationId: ctx.organizationId, ssoProvider: "manuel", ssoSubject: l.email, email: l.email, firstName: l.prenom, lastName: l.nom, memberships: { create: { organizationId: ctx.organizationId, scopeId, role: l.role } } },
        });
      }
      await ecrireAudit(tx, ctx, "user.import", "User", null, { crees: nouvelles.length, ignores, invalides: erreurs.length, scopeId });
      return succes(`${compter(nouvelles.length, "compte créé", "comptes créés")}. ${compter(ignores, "courriel déjà utilisé ignoré", "courriels déjà utilisés ignorés")}, ${compter(erreurs.length, "ligne invalide", "lignes invalides")}.`);
    },
    ["/administration/personnes"],
  );
}

/** Modifie l'identité d'un compte (prénom, nom, courriel). */
export async function modifierPersonne(_p: EtatAction, f: FormData): Promise<EtatAction> {
  const id = t(f, "id");
  const prenom = t(f, "prenom");
  const nom = t(f, "nom");
  const email = t(f, "email").toLowerCase();
  const erreurs: string[] = [];
  if (prenom.length < 1 || prenom.length > 60) erreurs.push("Le prénom comporte entre 1 et 60 caractères.");
  if (nom.length < 1 || nom.length > 60) erreurs.push("Le nom comporte entre 1 et 60 caractères.");
  if (!courriel.test(email)) erreurs.push("Le courriel n’est pas valide.");
  if (erreurs.length) return refus("La modification n’est pas valide.", erreurs);
  return executer(
    "personnes",
    async (ctx, tx) => {
      const u = await tx.user.findFirst({ where: { id, organizationId: ctx.organizationId } });
      if (!u) return refus("Personne introuvable.");
      if (await tx.user.findFirst({ where: { organizationId: ctx.organizationId, email, id: { not: id } } })) return refus(`Un autre compte utilise déjà le courriel ${email}.`);
      await tx.user.update({ where: { id }, data: { firstName: prenom, lastName: nom, email } });
      await ecrireAudit(tx, ctx, "user.update", "User", id, {});
      return succes(`Compte de ${prenom} ${nom} mis à jour.`);
    },
    ["/administration/personnes"],
  );
}
