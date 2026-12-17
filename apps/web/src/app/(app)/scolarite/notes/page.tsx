import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, Link, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { calculerPourEtudiant, chargerSemestre, lireRegles } from "@/features/scolarite/data";
import { CreerEvaluationForm } from "@/features/scolarite/CreerEvaluationForm";
import { ModifierEvaluation } from "@/features/scolarite/ModifierEvaluation";
import { moyenneMatiere } from "@/features/scolarite/calcul";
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

type NoteEtudiant = { note: { statut: string; valeur?: number }; commentaire: string | null } | undefined;

const STATUTS_NOTE: Record<string, string> = { ABSENT: "Absent", ABSENT_JUSTIFIE: "Absence justifiée", DISPENSE: "Dispensé", DEFAILLANT: "Défaillant" };

function NoteValeur({ n, bareme, grand = false }: { n: NoteEtudiant; bareme: number; grand?: boolean }) {
  if (!n) return <StatusBadge tone="neutral">Pas de note</StatusBadge>;
  if (n.note.statut === "NOTE" && typeof n.note.valeur === "number")
    return (
      <span className="whitespace-nowrap tabular-nums">
        <strong className={grand ? "text-2xl font-semibold" : "text-lg font-semibold"}>{formaterNombre(n.note.valeur)}</strong>
        <span className="text-fg-muted"> / {bareme}</span>
      </span>
    );
  return <StatusBadge tone="warning">{STATUTS_NOTE[n.note.statut] ?? n.note.statut}</StatusBadge>;
}

/**
 * Mes notes (étudiant) : la page s'ouvre sur les dernières notes publiées, puis une carte par matière
 * (intitulé, date, coefficient, note / barème sur une ligne) avec la moyenne de la matière à part.
 * Les moyennes d'UE et de compétence viennent ensuite ; l'explication du calcul reste repliée à côté.
 */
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
  const regles = periodes.regles;
  const fi = fil("Mes notes", "/scolarite/notes");
  const aucune = periodes.sortie.every((p) => p.d.evaluations.length === 0);

  // Dernières notes, tous semestres confondus : ce que l'étudiant vient chercher en ouvrant la page.
  const recentes = periodes.sortie
    .flatMap(({ d }) => d.evaluations.map((e) => ({ e, nom: d.nomsMatieres[e.courseId] ?? "Matière", n: d.notes.get(ctx.userId)?.get(e.id) as NoteEtudiant })))
    .filter((x) => x.n)
    .sort((a, b) => (b.e.date?.getTime() ?? 0) - (a.e.date?.getTime() ?? 0))
    .slice(0, 4);

  const explication = (
    <details className="group text-sm">
      <summary className="cursor-pointer font-medium text-accent underline-offset-2 hover:underline">Comment cette moyenne est-elle calculée ?</summary>
      <p className="mt-2 max-w-prose text-fg-muted">
        Moyenne pondérée par les coefficients. Elle reste « provisoire » tant que toutes les notes de la matière ne sont pas publiées : elle peut donc encore évoluer. Une UE est validée à partir de {formaterNombre(regles.seuilUE, 1)} sur 20
        {regles.compensation.active ? `, ou compensée si la moyenne du semestre atteint ${formaterNombre(regles.seuilSemestre, 1)} et l’UE ${formaterNombre(regles.compensation.planchUE, 1)}` : ""}
        {regles.bonificationPlafond > 0 ? `. Bonification : jusqu’à ${formaterNombre(regles.bonificationPlafond, 1)} ${pluriel(regles.bonificationPlafond, "point")} par UE` : ""}. Règles de l’établissement, version {regles.version}.
      </p>
    </details>
  );

  return (
    <PageShell>
      <PageHeader title="Mes notes" breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/notes" />
      {aucune ? (
        <EmptyState icon={ClipboardList} title="Aucune note publiée" description="Les notes de chaque matière seront publiées par l’enseignant. Vous serez prévenu à chaque publication." />
      ) : null}
      {recentes.length ? (
        <section aria-labelledby="dernieres-notes" className="flex flex-col gap-3">
          <h2 id="dernieres-notes" className="text-lg font-semibold">
            Dernières notes
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {recentes.map(({ e, nom, n }) => (
              <li key={e.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <span className="text-sm text-fg-muted">{nom}</span>
                <span className="font-medium leading-snug">{e.titre}</span>
                <span className="mt-auto flex items-end justify-between gap-2">
                  <span className="text-sm text-fg-muted">{e.date ? formaterDate(e.date) : "Sans date"}</span>
                  <NoteValeur n={n} bareme={e.bareme} grand />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {periodes.sortie.map(({ code, d, r }) => {
        if (d.evaluations.length === 0) return null;
        // Une matière peut compter dans plusieurs UE : elle n'apparaît qu'une fois, ses coefficients sont listés.
        const matieres = new Map<string, { ues: { code: string; coef: number }[] }>();
        for (const u of d.ues) for (const m of u.matieres) matieres.set(m.matiereId, { ues: [...(matieres.get(m.matiereId)?.ues ?? []), { code: u.code, coef: m.coefficient }] });
        const comps = new Map<string, { moyenne: number | null; ects: number }[]>();
        for (const u of r.ues) if (u.competenceId) comps.set(u.competenceId, [...(comps.get(u.competenceId) ?? []), { moyenne: u.moyenne, ects: u.ects }]);
        const tri = (a: string, b: string) => (d.nomsMatieres[a] ?? "").localeCompare(d.nomsMatieres[b] ?? "", "fr", { numeric: true });
        const avecNotes = new Set(d.evaluations.map((e) => e.courseId));
        const ordre = [...matieres.keys()].filter((id) => avecNotes.has(id)).sort(tri);
        const sansNote = [...matieres.keys()].filter((id) => !avecNotes.has(id)).sort(tri);
        return (
          <section key={`${code}-${d.programId}`} aria-labelledby={`s-${code}`} className="flex flex-col gap-4">
            <h2 id={`s-${code}`} className="text-lg font-semibold">
              Semestre {code} : notes par matière
            </h2>
            <div className="grid gap-4 xl:grid-cols-2">
              {ordre.map((id) => {
                const evs = d.evaluations.filter((e) => e.courseId === id);
                const nom = d.nomsMatieres[id] ?? "Matière";
                const moy = moyenneMatiere(id, evs.map((e) => ({ id: e.id, matiereId: e.courseId, poids: e.poids, bareme: e.bareme, note: d.notes.get(ctx.userId)?.get(e.id)?.note ?? null })), regles.absenceEvaluation);
                return (
                  <section key={id} aria-labelledby={`m-${code}-${id}`} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <h3 id={`m-${code}-${id}`} className="min-w-0 text-[1.0625rem] font-medium leading-snug">
                        {nom}
                      </h3>
                      <p className="flex items-center gap-2 rounded-md bg-surface-muted px-3 py-1.5">
                        <span className="text-sm text-fg-muted">Moyenne</span>
                        <strong className="tabular-nums">{moy.moyenne === null ? "–" : `${formaterNombre(moy.moyenne)} / 20`}</strong>
                        {moy.moyenne !== null && moy.provisoire ? <StatusBadge tone="warning">Provisoire</StatusBadge> : null}
                      </p>
                    </div>
                    {evs.length === 0 ? (
                      <p className="text-fg-muted">Aucune note publiée pour l’instant.</p>
                    ) : (
                      <table className="w-full text-left">
                        <caption className="sr-only">Notes de {nom}</caption>
                        <thead className="text-sm text-fg-muted">
                          <tr>
                            <th scope="col" className="pb-1 font-normal">Évaluation</th>
                            <th scope="col" className="pb-1 font-normal max-sm:hidden">Date</th>
                            <th scope="col" className="pb-1 text-right font-normal">Coef.</th>
                            <th scope="col" className="pb-1 text-right font-normal">Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {evs.map((e) => {
                            const n = d.notes.get(ctx.userId)?.get(e.id) as NoteEtudiant;
                            return (
                              <tr key={e.id} className="border-t border-border align-baseline">
                                <th scope="row" className="py-2 pr-3 font-normal">
                                  {e.titre}
                                  {n?.commentaire ? <span className="block text-sm text-fg-muted">{n.commentaire}</span> : null}
                                </th>
                                <td className="py-2 pr-3 text-fg-muted max-sm:hidden">{e.date ? formaterDate(e.date) : "–"}</td>
                                <td className="py-2 pr-3 text-right tabular-nums text-fg-muted">{formaterNombre(e.poids, 1)}</td>
                                <td className="py-2 text-right">
                                  <NoteValeur n={n} bareme={e.bareme} />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                    {moy.moyenne !== null && moy.provisoire ? explication : null}
                  </section>
                );
              })}
            </div>
            {sansNote.length ? (
              <p className="rounded-lg border border-border bg-surface px-5 py-4 text-fg-muted">
                <span className="font-medium text-fg">Pas encore de note publiée : </span>
                {sansNote.map((id) => d.nomsMatieres[id] ?? "Matière").join(", ")}.
              </p>
            ) : null}
            <Card title={`Semestre ${code} : UE et compétences`} headingLevel={3}>
              <table className="w-full text-left">
                <caption className="sr-only">Moyennes des UE du semestre {code}</caption>
                <thead className="text-sm text-fg-muted">
                  <tr>
                    <th scope="col" className="pb-1 font-normal">UE</th>
                    <th scope="col" className="pb-1 font-normal max-md:hidden">Compétence</th>
                    <th scope="col" className="pb-1 text-right font-normal">Moyenne</th>
                    <th scope="col" className="pb-1 text-right font-normal">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {r.ues.map((ue) => {
                    const c = ue.competenceId ? d.competences.get(ue.competenceId) : undefined;
                    return (
                      <tr key={ue.ueId} className="border-t border-border align-baseline">
                        <th scope="row" className="py-2 pr-3 font-normal">{ue.nom}</th>
                        <td className="py-2 pr-3 text-fg-muted max-md:hidden">{c ? `${c.code} ${c.nom}` : "–"}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          <strong>{ue.moyenne === null ? "–" : `${formaterNombre(ue.moyenne)} / 20`}</strong>
                          {ue.moyenne !== null && ue.provisoire ? <span className="ml-2"><StatusBadge tone="warning">Provisoire</StatusBadge></span> : null}
                          {ue.bonification > 0 ? <span className="block text-sm text-fg-muted">dont {formaterNombre(ue.bonification)} de bonification</span> : null}
                        </td>
                        <td className="py-2 text-right"><BadgeUE statut={ue.statut} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {explication}
              <Link href="/scolarite/semestre">Voir le bilan du semestre</Link>
            </Card>
          </section>
        );
      })}
      <Glossaire />
    </PageShell>
  );
}
