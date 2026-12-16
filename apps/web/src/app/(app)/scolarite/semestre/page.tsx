import type { Metadata } from "next";
import { GraduationCap } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { moyenneCompetence } from "@/features/scolarite/calcul";
import { calculerPourEtudiant, chargerSemestre, decisionsPubliees, departementsVisibles, lireRegles, lireVerrouJury, listerSemestres } from "@/features/scolarite/data";
import { RecalculerBouton, SemestreSelect } from "@/features/scolarite/JuryClient";
import { formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { tableauSemestre, type LigneSemestre } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, BadgeSemestre, BadgeUE, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Semestre – Scolarité" };

type SP = Promise<{ s?: string }>;

export default function Page({ searchParams }: { searchParams: SP }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenu({ searchParams }: { searchParams: SP }) {
  const ctx = await getContext();
  if (droits.estEtudiant(ctx.dbRole)) return <MonSemestre />;
  const fi = fil("Validation de semestre", "/scolarite/semestre");
  if (!droits.peutVoirValidation(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Validation de semestre" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const { s } = await searchParams;
  const data = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const options = await listerSemestres(tx, ctx, await departementsVisibles(tx, ctx));
    const option = options.find((o) => o.id === s) ?? options[0];
    return { regles, options, option, t: option ? await tableauSemestre(tx, ctx, option, regles) : null };
  });
  const { regles, options, option, t } = data;
  if (!option || !t)
    return (
      <PageShell>
        <PageHeader title="Validation de semestre" breadcrumbs={fi} />
        <SousNav role={ctx.dbRole} courant="/scolarite/semestre" />
        <EmptyState icon={GraduationCap} title="Aucun semestre à valider" description="Les UE et les inscriptions d’un semestre sont nécessaires pour calculer les validations." />
      </PageShell>
    );
  const colonnes: DataColumn<LigneSemestre>[] = [
    { id: "nom", header: "Étudiant", isRowHeader: true, sortValue: (l) => l.nom, cell: (l) => <span className="font-medium">{l.nom}</span> },
    ...t.ues.map<DataColumn<LigneSemestre>>((u) => ({
      id: u.id,
      header: `${u.code} (moyenne et état)`,
      sortValue: (l) => l.ues.find((x) => x.ueId === u.id)?.moyenne ?? -1,
      cell: (l) => {
        const r = l.ues.find((x) => x.ueId === u.id);
        return r ? (
          <span className="flex flex-col items-start gap-1">
            <span className="tabular-nums">
              <span className="sr-only">{u.code}, moyenne </span>
              {formaterNombre(r.moyenne)}
              {r.provisoire ? " (provisoire)" : ""}
            </span>
            <BadgeUE statut={r.statut} />
          </span>
        ) : null;
      },
    })),
    { id: "moy", header: "Moyenne du semestre", align: "end", sortValue: (l) => l.moyenne ?? -1, cell: (l) => formaterNombre(l.moyenne) },
    { id: "statut", header: "Semestre", sortValue: (l) => l.statut, cell: (l) => <BadgeSemestre statut={l.statut} /> },
    {
      id: "bloq",
      header: "Bloquants",
      cell: (l) =>
        l.bloquants.length ? (
          <details>
            <summary className="cursor-pointer">{l.bloquants.length} point{l.bloquants.length > 1 ? "s" : ""}</summary>
            <ul className="mt-1 list-disc pl-5 text-sm text-fg-muted">
              {l.bloquants.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </details>
        ) : (
          "Aucun"
        ),
    },
    { id: "prop", header: "Proposition au jury", cell: (l) => (l.propose ? `${l.propose} : ${regles.codesJury.find((c) => c.code === l.propose)?.label ?? ""}` : "Calcul incomplet") },
  ];
  const valides = t.lignes.filter((l) => l.statut === "VALIDE").length;
  const attente = t.lignes.filter((l) => l.statut === "EN_ATTENTE").length;
  const lectureSeule = regles.modes.validation === "connecte";
  return (
    <PageShell>
      <PageHeader title="Validation de semestre et de compétence" description="Moyennes par UE calculées avec les règles en vigueur, validation proposée avant le jury." breadcrumbs={fi} actions={<LinkButton href={`/scolarite/jury?s=${encodeURIComponent(option.id)}`} variant="secondary">Préparer le jury</LinkButton>} />
      <SousNav role={ctx.dbRole} courant="/scolarite/semestre" />
      <SemestreSelect options={options.map((o) => ({ id: o.id, label: o.label }))} courant={option.id} chemin="/scolarite/semestre" />
      {lectureSeule ? <p role="note" className="rounded-md bg-warning-soft px-3 py-2 text-warning-fg">La validation est gérée dans l’outil connecté : cet écran est en lecture seule.</p> : null}
      <Card>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div><dt className="text-sm text-fg-muted">Étudiants</dt><dd className="text-2xl font-semibold tabular-nums">{t.lignes.length}</dd></div>
          <div><dt className="text-sm text-fg-muted">Semestre validé (proposition)</dt><dd className="text-2xl font-semibold tabular-nums">{valides}</dd></div>
          <div><dt className="text-sm text-fg-muted">En attente (notes manquantes)</dt><dd className="text-2xl font-semibold tabular-nums">{attente}</dd></div>
        </dl>
        <p className="text-fg-muted">Règles appliquées : version {regles.version}, UE validée à {formaterNombre(regles.seuilUE, 1)}, compensation {regles.compensation.active ? `active à partir de ${formaterNombre(regles.compensation.planchUE, 1)}` : "désactivée"} [à confirmer].</p>
        <RecalculerBouton periodId={option.periodId} programId={option.programId} actif={droits.peutSaisirDecisionJury(ctx.dbRole) && !lectureSeule} />
      </Card>
      <Tableau label={`Validation du semestre, ${option.label}`} columns={colonnes} rows={t.lignes} defaultSort={{ column: "nom", direction: "ascending" }} emptyState={<EmptyState title="Aucun étudiant inscrit" description="Aucune inscription n’est rattachée à ce semestre." headingLevel={2} />} />
      <Glossaire />
    </PageShell>
  );
}

async function MonSemestre() {
  const ctx = await getContext();
  const data = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const insc = await tx.enrollment.findMany({
      where: { organizationId: ctx.organizationId, studentId: ctx.userId },
      select: { programId: true, academicYearId: true },
      orderBy: { academicYear: { startsOn: "desc" } },
      take: 2,
    });
    const sortie = [];
    for (const i of insc) {
      const periods = await tx.period.findMany({ where: { organizationId: ctx.organizationId, academicYearId: i.academicYearId, teachingUnits: { some: { programId: i.programId } } }, orderBy: { number: "desc" } });
      for (const p of periods) {
        const d = await chargerSemestre(tx, ctx, p.id, i.programId, { etudiantIds: [ctx.userId], publieesSeulement: true });
        const sr = await tx.semesterResult.findUnique({ where: { studentId_periodId: { studentId: ctx.userId, periodId: p.id } }, include: { decisions: { orderBy: { createdAt: "desc" }, take: 1 } } });
        const verrou = await lireVerrouJury(tx, ctx.organizationId, p.id, i.programId);
        const dec = decisionsPubliees(verrou) ? sr?.decisions[0] : null;
        const code = dec ? (dec.code ?? regles.codesJury.find((c) => c.outcome === dec.outcome)?.code ?? null) : null;
        sortie.push({ code: p.code, d, r: calculerPourEtudiant(d, ctx.userId, regles), decision: code ? { code, label: regles.codesJury.find((c) => c.code === code)?.label ?? code } : null });
      }
    }
    return sortie;
  });
  const fi = fil("Mon semestre", "/scolarite/semestre");
  return (
    <PageShell>
      <PageHeader title="Mon semestre" description="État de validation de vos UE et de vos compétences. Seules les notes publiées sont prises en compte." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/semestre" />
      {data.length === 0 ? <EmptyState icon={GraduationCap} title="Aucun semestre à afficher" description="Votre inscription et les UE de votre semestre apparaîtront ici." /> : null}
      {data.map(({ code, d, r, decision }) => {
        const comps = new Map<string, { moyenne: number | null; ects: number }[]>();
        for (const u of r.ues) if (u.competenceId) comps.set(u.competenceId, [...(comps.get(u.competenceId) ?? []), { moyenne: u.moyenne, ects: u.ects }]);
        return (
          <section key={code} aria-labelledby={`sem-${code}`} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`sem-${code}`} className="text-xl font-semibold">Semestre {code}</h2>
              <BadgeSemestre statut={r.statut} />
              {decision ? <StatusBadge tone="info">Décision du jury : {decision.code} ({decision.label})</StatusBadge> : <StatusBadge tone="neutral">Jury : résultats non publiés</StatusBadge>}
            </div>
            <p className="text-fg-muted">
              Moyenne du semestre : <strong className="tabular-nums">{r.moyenne === null ? "indisponible" : `${formaterNombre(r.moyenne)} sur 20`}</strong>
              {r.ues.some((u) => u.provisoire) ? " (provisoire : toutes les notes ne sont pas encore publiées)" : ""}. Crédits acquis : {formaterNombre(r.ectsAcquis, 0)}. Cette situation est une proposition tant que le jury n’a pas publié ses résultats.
            </p>
            <Tableau
              label={`Mes UE du semestre ${code}`}
              columns={[
                { id: "u", header: "UE", isRowHeader: true, cell: (u) => u.nom },
                { id: "c", header: "Compétence", cell: (u) => (u.competenceId ? (d.competences.get(u.competenceId)?.code ?? "") : "") },
                { id: "m", header: "Moyenne sur 20", align: "end", cell: (u) => `${formaterNombre(u.moyenne)}${u.provisoire ? " (provisoire)" : ""}` },
                { id: "e", header: "Crédits", align: "end", cell: (u) => formaterNombre(u.ects, 0) },
                { id: "s", header: "État", cell: (u) => <BadgeUE statut={u.statut} /> },
              ]}
              rows={r.ues.map((u) => ({ ...u, id: u.ueId }))}
            />
            {comps.size ? (
              <Card title="Compétences" headingLevel={3}>
                <ul className="flex flex-col gap-1">
                  {[...comps.entries()].map(([id, ues]) => {
                    const c = d.competences.get(id);
                    const m = moyenneCompetence(ues);
                    return (
                      <li key={id}>
                        <span className="font-medium">{c ? `${c.code} ${c.nom}` : "Compétence"}</span> : {m.moyenne === null ? "pas encore de moyenne" : `${formaterNombre(m.moyenne)} sur 20${m.complete ? "" : " (provisoire)"}`}. La validation d’une compétence se décide avec les UE des deux semestres de l’année.
                      </li>
                    );
                  })}
                </ul>
              </Card>
            ) : null}
            {r.bloquants.length ? (
              <Card title="Ce qui manque encore" headingLevel={3}>
                <ul className="list-disc pl-5 text-fg-muted">{r.bloquants.map((b) => <li key={b}>{b}</li>)}</ul>
              </Card>
            ) : null}
          </section>
        );
      })}
      <Glossaire />
    </PageShell>
  );
}
