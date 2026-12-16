import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { calculerPourEtudiant, chargerSemestre, lireRegles } from "@/features/scolarite/data";
import { CreerEvaluationForm } from "@/features/scolarite/CreerEvaluationForm";
import { ModifierEvaluation } from "@/features/scolarite/ModifierEvaluation";
import { moyenneCompetence, moyenneMatiere } from "@/features/scolarite/calcul";
import { LIBELLE_EVALUATION, formaterDate, formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { listeEvaluations, matieresGerables, type LigneEvaluation } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, BadgeEvaluation, BadgeUE, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";
import { pluriel } from "@/lib/pluriel";

export const metadata: Metadata = { title: "Notes – Scolarité" };

type SP = Promise<{ matiere?: string }>;

export default function Page({ searchParams }: { searchParams: SP }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

/** Paramètre d'URL entrant : ?matiere=<courseId> (lien depuis le prévisionnel) limite la liste à une matière. */
async function Contenu({ searchParams }: { searchParams: SP }) {
  const { matiere } = await searchParams;
  const ctx = await getContext();
  if (droits.estEtudiant(ctx.dbRole)) return <MesNotes />;
  const fi = fil("Évaluations et notes", "/scolarite/notes");
  if (!droits.peutConsulterNotes(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Évaluations et notes" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const mine = !droits.voitToutesEvaluations(ctx.dbRole);
  const saisie = droits.peutSaisirNotes(ctx.dbRole);
  const { evals: toutes, matieres } = await inTenant(ctx, async (tx) => ({ evals: await listeEvaluations(tx, ctx, mine), matieres: await matieresGerables(tx, ctx, mine) }));
  const filtre = matiere ? matieres.find((m) => m.id === matiere) : undefined;
  const evals = filtre ? toutes.filter((e) => e.matiereId === filtre.id) : toutes;
  const colonnes: DataColumn<LigneEvaluation>[] = [
    { id: "titre", header: "Évaluation", isRowHeader: true, sortValue: (e) => e.titre, cell: (e) => <><span className="font-medium">{e.titre}</span><span className="block text-sm text-fg-subtle">{LIBELLE_EVALUATION[e.kind] ?? e.kind}</span></> },
    { id: "matiere", header: "Matière", sortValue: (e) => e.matiere, cell: (e) => <Link href={`/previsionnel/matieres/${e.matiereId}`}>{e.matiere}</Link> },
    { id: "date", header: "Date", sortValue: (e) => e.dateTri, cell: (e) => e.date ?? "Sans date" },
    { id: "bareme", header: "Barème", align: "end", cell: (e) => `sur ${e.bareme}` },
    { id: "poids", header: "Coefficient", align: "end", cell: (e) => formaterNombre(e.poids, 1) },
    { id: "notes", header: "Notes saisies", align: "end", cell: (e) => `${e.notes} sur ${e.effectif}` },
    { id: "etat", header: "État", cell: (e) => <BadgeEvaluation etat={e.etat} /> },
    { id: "action", header: saisie ? "Saisie" : "Consultation", cell: (e) => <LinkButton href={`/scolarite/notes/${e.id}`} variant="secondary">{saisie ? "Ouvrir" : "Consulter"}<span className="sr-only"> {saisie ? "la saisie" : "les notes"} de {e.titre}</span></LinkButton> },
    ...(saisie ? [{ id: "gerer", header: "Gérer", cell: (e: LigneEvaluation) => <ModifierEvaluation e={{ id: e.id, titre: e.titre, kind: e.kind, date: e.dateTri.slice(0, 10), bareme: e.bareme, poids: e.poids, notes: e.notes, publiee: e.publiee }} /> }] : []),
  ];
  return (
    <PageShell>
      <PageHeader
        title="Évaluations et notes"
        description={mine ? "Les évaluations de vos matières : saisie, import, publication." : "Les évaluations du département : saisie, correction tracée, publication."}
        breadcrumbs={fi}
        actions={<CreerEvaluationForm matieres={matieres} />}
      />
      <SousNav role={ctx.dbRole} courant="/scolarite/notes" />
      {filtre ? (
        <p className="flex flex-wrap items-center gap-3 text-fg-muted">
          Évaluations de {filtre.label} uniquement.
          <LinkButton href="/scolarite/notes" variant="secondary">
            Afficher toutes les évaluations
          </LinkButton>
        </p>
      ) : null}
      <Tableau
        label="Évaluations"
        columns={colonnes}
        rows={evals}
        emptyState={<EmptyState icon={ClipboardList} title="Aucune évaluation" description="Créez une évaluation pour ouvrir la saisie des notes." headingLevel={2} />}
      />
      <Glossaire />
    </PageShell>
  );
}

async function MesNotes() {
  const ctx = await getContext();
  const periodes = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const insc = await tx.enrollment.findMany({
      where: { organizationId: ctx.organizationId, studentId: ctx.userId },
      select: { programId: true, academicYearId: true, academicYear: { select: { startsOn: true } } },
      orderBy: { academicYear: { startsOn: "desc" } },
      take: 2,
    });
    const sortie = [];
    for (const i of insc) {
      const periods = await tx.period.findMany({
        where: { organizationId: ctx.organizationId, academicYearId: i.academicYearId, teachingUnits: { some: { programId: i.programId } } },
        orderBy: { number: "desc" },
      });
      for (const p of periods) {
        const d = await chargerSemestre(tx, ctx, p.id, i.programId, { etudiantIds: [ctx.userId], publieesSeulement: true });
        sortie.push({ code: p.code, d, r: calculerPourEtudiant(d, ctx.userId, regles) });
      }
    }
    return { sortie, regles };
  });
  const fi = fil("Mes notes", "/scolarite/notes");
  return (
    <PageShell>
      <PageHeader title="Mes notes" description="Notes publiées par évaluation, moyennes par UE et par compétence. Les moyennes sont calculées avec les règles de votre établissement." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/notes" />
      <details className="max-w-3xl rounded-md border border-border bg-surface px-4 py-3">
        <summary className="cursor-pointer font-medium">Comment sont calculées mes moyennes ?</summary>
        <p className="mt-2 text-fg-muted">
          Une moyenne est dite « provisoire » tant que des notes d’une matière ne sont pas publiées. Règles appliquées (MCC, version {periodes.regles.version}) : une UE est validée à partir de {formaterNombre(periodes.regles.seuilUE, 1)} sur 20
          {periodes.regles.compensation.active ? `, et compensée entre UE du semestre à partir de ${formaterNombre(periodes.regles.compensation.planchUE, 1)} si la moyenne du semestre atteint ${formaterNombre(periodes.regles.seuilSemestre, 1)}` : ""}
          {periodes.regles.bonificationPlafond > 0 ? `. Bonification : jusqu’à ${formaterNombre(periodes.regles.bonificationPlafond, 1)} ${pluriel(periodes.regles.bonificationPlafond, "point")} par UE` : ""}.
        </p>
      </details>
      {periodes.sortie.every((p) => p.d.evaluations.length === 0) ? (
        <EmptyState icon={ClipboardList} title="Aucune note publiée" description="Les notes de chaque matière seront publiées par l’enseignant. Vous serez prévenu à chaque publication." />
      ) : null}
      {periodes.sortie.map(({ code, d, r }) => {
        if (d.evaluations.length === 0) return null;
        const comps = new Map<string, { moyenne: number | null; ects: number }[]>();
        for (const u of r.ues) if (u.competenceId) comps.set(u.competenceId, [...(comps.get(u.competenceId) ?? []), { moyenne: u.moyenne, ects: u.ects }]);
        return (
          <section key={`${code}-${d.programId}`} aria-labelledby={`s-${code}`} className="flex flex-col gap-4">
            <h2 id={`s-${code}`} className="text-xl font-semibold">
              Semestre {code}
            </h2>
            {[...comps.entries()].length ? (
              <Card title="Moyennes par compétence" headingLevel={3}>
                <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
                  {[...comps.entries()].map(([id, ues]) => {
                    const c = d.competences.get(id);
                    const m = moyenneCompetence(ues);
                    return (
                      <li key={id}>
                        <span className="font-medium">{c ? `${c.code} ${c.nom}` : "Compétence"}</span> : {m.moyenne === null ? "pas encore de moyenne" : `${formaterNombre(m.moyenne)} sur 20`}
                        {m.moyenne !== null && !m.complete ? " (provisoire)" : ""}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ) : null}
            {r.ues.map((ue) => {
              const def = d.ues.find((u) => u.id === ue.ueId)!;
              return (
                <Card key={ue.ueId} title={`${ue.nom}`} headingLevel={3} actions={<BadgeUE statut={ue.statut} />}>
                  <p>
                    <span className="sr-only">{ue.code}, </span>
                    Moyenne : <strong className="tabular-nums">{formaterNombre(ue.moyenne)} sur 20</strong>
                    {ue.provisoire ? " (provisoire)" : ""}
                    {ue.bonification > 0 ? `, bonification de ${formaterNombre(ue.bonification)} ${pluriel(ue.bonification, "point")} ${pluriel(ue.bonification, "incluse", "incluses")}` : ""}
                  </p>
                  {def.matieres.map((m) => {
                    const evs = d.evaluations.filter((e) => e.courseId === m.matiereId);
                    const nom = d.nomsMatieres[m.matiereId] ?? "Matière";
                    const moy = moyenneMatiere(m.matiereId, evs.map((e) => ({ id: e.id, matiereId: e.courseId, poids: e.poids, bareme: e.bareme, note: d.notes.get(ctx.userId)?.get(e.id)?.note ?? null })), periodes.regles.absenceEvaluation);
                    return (
                      <section key={m.matiereId} aria-label={nom} className="flex flex-col gap-2">
                        <h4 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-medium">
                          <span>{nom}</span>
                          <span className="tabular-nums">
                            {moy.moyenne === null ? "Moyenne indisponible" : `Moyenne ${formaterNombre(moy.moyenne)} sur 20`}
                          </span>
                          {moy.provisoire ? <StatusBadge tone="warning">Provisoire</StatusBadge> : null}
                          <span className="text-sm font-normal text-fg-muted">coefficient {formaterNombre(m.coefficient, 1)} dans l’UE</span>
                        </h4>
                        {evs.length === 0 ? (
                          <p className="text-fg-muted">Les notes de cette matière seront publiées par l’enseignant.</p>
                        ) : (
                          <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-surface-muted">
                            {evs.map((e) => {
                              const n = d.notes.get(ctx.userId)?.get(e.id);
                              return (
                                <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2">
                                  <span className="min-w-0">
                                    <span className="font-medium">{e.titre}</span>
                                    <span className="block text-sm text-fg-muted">
                                      {e.date ? `${formaterDate(e.date)}, ` : ""}coefficient {formaterNombre(e.poids, 1)}
                                      {n?.commentaire ? `. ${n.commentaire}` : ""}
                                    </span>
                                  </span>
                                  <span className="tabular-nums">
                                    {!n ? (
                                      <StatusBadge tone="neutral">Pas de note</StatusBadge>
                                    ) : n.note.statut === "NOTE" ? (
                                      <strong>{formaterNombre(n.note.valeur)} / {e.bareme}</strong>
                                    ) : (
                                      <StatusBadge tone="warning">{{ ABSENT: "Absent", ABSENT_JUSTIFIE: "Absence justifiée", DISPENSE: "Dispensé", DEFAILLANT: "Défaillant" }[n.note.statut]}</StatusBadge>
                                    )}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })}
                </Card>
              );
            })}
          </section>
        );
      })}
      <Glossaire />
    </PageShell>
  );
}
