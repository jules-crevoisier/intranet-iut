"use server";

import { revalidatePath } from "next/cache";
import { getContext, inTenant } from "@/server/context";
import type { ResultatAction } from "./actions";
import { auditer, calculerPourEtudiant, chargerSemestre, decisionsPubliees, lireRegles, lireVerrouJury, nomComplet } from "./data";
import { estTypeDocument, libelleDocument, numeroDocument, type ContenuDocument, type TypeDocument } from "./documents";
import * as droits from "./permissions";

const ko = (message: string): ResultatAction => ({ ok: false, message });
const ok = (message: string): ResultatAction => ({ ok: true, message });

/**
 * Émet un document officiel : l'étudiant pour lui-même, le secrétariat pour n'importe quel étudiant.
 * Le contenu est figé à l'émission, numéroté et archivé.
 */
export async function emettreDocument(kind: string, periodId: string | null, studentIdDemande: string | null): Promise<ResultatAction & { id?: string }> {
  const ctx = await getContext();
  if (!estTypeDocument(kind)) return ko("Type de document inconnu.");
  const type: TypeDocument = kind;
  const pourAutrui = droits.estSecretariat(ctx.dbRole);
  if (!pourAutrui && !droits.estEtudiant(ctx.dbRole)) return ko("Action refusée : votre rôle ne permet pas cette opération.");
  const studentId = pourAutrui && studentIdDemande ? String(studentIdDemande) : ctx.userId;
  if (pourAutrui && !studentIdDemande) return ko("Choisissez un étudiant.");
  return inTenant(ctx, async (tx) => {
    const etudiant = await tx.user.findFirst({ where: { id: studentId, organizationId: ctx.organizationId, active: true }, select: { firstName: true, lastName: true } });
    if (!etudiant) return ko("Étudiant introuvable.");
    const insc = await tx.enrollment.findFirst({
      where: { organizationId: ctx.organizationId, studentId },
      orderBy: { academicYear: { startsOn: "desc" } },
      select: { programId: true, regime: true, status: true, program: { select: { name: true } }, academicYear: { select: { label: true } } },
    });
    if (!insc) return ko("Aucune inscription trouvée : le document ne peut pas être établi.");
    const nom = nomComplet(etudiant);
    let contenu: ContenuDocument;
    let period: string | null = null;
    if (type === "ATTESTATION_SCOLARITE") {
      if (insc.status !== "INSCRIT") return ko("L’inscription n’est pas active : une attestation de scolarité ne peut pas être délivrée.");
      contenu = { type, etudiant: nom, formation: insc.program.name, anneeUniversitaire: insc.academicYear.label, regime: insc.regime };
    } else {
      if (!periodId) return ko("Choisissez un semestre.");
      const p = await tx.period.findFirst({ where: { id: periodId, organizationId: ctx.organizationId, teachingUnits: { some: { programId: insc.programId } } }, select: { id: true, code: true } });
      if (!p) return ko("Semestre introuvable pour cette formation.");
      period = p.id;
      const regles = await lireRegles(tx, ctx.organizationId);
      const d = await chargerSemestre(tx, ctx, p.id, insc.programId, { etudiantIds: [studentId], publieesSeulement: true });
      const r = calculerPourEtudiant(d, studentId, regles);
      const sr = await tx.semesterResult.findUnique({ where: { studentId_periodId: { studentId, periodId: p.id } }, include: { decisions: { orderBy: { createdAt: "desc" }, take: 1 } } });
      const verrou = await lireVerrouJury(tx, ctx.organizationId, p.id, insc.programId);
      const dec = decisionsPubliees(verrou) ? sr?.decisions[0] : null;
      const code = dec ? (dec.code ?? regles.codesJury.find((c) => c.outcome === dec.outcome)?.code ?? null) : null;
      contenu = {
        type,
        etudiant: nom,
        formation: insc.program.name,
        anneeUniversitaire: insc.academicYear.label,
        semestre: p.code,
        lignes: r.ues.map((u) => ({ ue: u.nom, moyenne: u.moyenne, credits: u.ects, etat: u.statut, provisoire: u.provisoire })),
        moyenne: r.moyenne,
        creditsAcquis: r.ectsAcquis,
        decision: code ? `${code} : ${regles.codesJury.find((c) => c.code === code)?.label ?? code}` : null,
        provisoire: !code || r.ues.some((u) => u.provisoire),
      };
    }
    const annee = new Date().getFullYear();
    const dejaEmis = await tx.officialDocument.count({ where: { organizationId: ctx.organizationId, kind: type, reference: { startsWith: numeroDocument(type, annee, 1).slice(0, -4) } } });
    const reference = numeroDocument(type, annee, dejaEmis + 1);
    const doc = await tx.officialDocument.create({
      data: { organizationId: ctx.organizationId, studentId, kind: type, reference, periodId: period, issuedById: ctx.userId, snapshot: JSON.parse(JSON.stringify(contenu)) },
      select: { id: true },
    });
    await auditer(tx, ctx, "document.emettre", "OfficialDocument", doc.id, { type, reference, etudiant: studentId });
    revalidatePath("/scolarite/documents");
    return { ...ok(`${libelleDocument(type)} n° ${reference} établi.`), id: doc.id };
  });
}

/** Révoque un document déjà émis (secrétariat) : il reste archivé mais n'est plus valable. */
export async function revoquerDocument(id: string, motif: string): Promise<ResultatAction> {
  const ctx = await getContext();
  if (!droits.estSecretariat(ctx.dbRole)) return ko("Action refusée : votre rôle ne permet pas cette opération.");
  const raison = String(motif ?? "").trim();
  if (raison.length < 5 || raison.length > 300) return ko("Indiquez un motif de 5 à 300 caractères.");
  return inTenant(ctx, async (tx) => {
    const d = await tx.officialDocument.findFirst({ where: { id: String(id), organizationId: ctx.organizationId } });
    if (!d) return ko("Document introuvable.");
    if (d.revokedAt) return ok("Document déjà révoqué.");
    await tx.officialDocument.update({ where: { id: d.id }, data: { revokedAt: new Date(), revokedReason: raison, revokedById: ctx.userId } });
    await auditer(tx, ctx, "document.revoquer", "OfficialDocument", d.id, { reference: d.reference, motif: raison });
    revalidatePath("/scolarite/documents");
    return ok(`Document ${d.reference} révoqué.`);
  });
}
