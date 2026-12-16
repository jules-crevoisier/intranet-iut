import type { Metadata } from "next";
import { Gavel } from "lucide-react";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { departementsVisibles, lireRegles, listerSemestres } from "@/features/scolarite/data";
import { DecisionJury, JuryActions, SemestreSelect } from "@/features/scolarite/JuryClient";
import { JuryMembres } from "@/features/scolarite/JuryMembres";
import { evaluerQuorum } from "@/features/scolarite/quorum";
import { formaterDateHeure, formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { tableauSemestre, type LigneSemestre } from "@/features/scolarite/queries";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, BadgeSemestre, BadgeUE, ChargementPage, Glossaire, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Jury – Scolarité" };

type SP = Promise<{ s?: string; cas?: string }>;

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
  const fi = fil("Jury", "/scolarite/jury");
  if (!droits.peutVoirValidation(ctx.dbRole))
    return (
      <PageShell>
        <PageHeader title="Préparation et séance de jury" breadcrumbs={fi} />
        <AccesRefuse />
      </PageShell>
    );
  const { s, cas } = await searchParams;
  const data = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const options = await listerSemestres(tx, ctx, await departementsVisibles(tx, ctx));
    const option = options.find((o) => o.id === s) ?? options[0];
    const t = option ? await tableauSemestre(tx, ctx, option, regles) : null;
    const membres = option
      ? await tx.juryMember.findMany({
          where: { organizationId: ctx.organizationId, periodId: option.periodId, programId: option.programId },
          select: { id: true, userId: true, isPresident: true, present: true, user: { select: { firstName: true, lastName: true } } },
          orderBy: [{ isPresident: "desc" }, { user: { lastName: "asc" } }],
        })
      : [];
    const enseignants = await tx.user.findMany({
      where: { organizationId: ctx.organizationId, active: true, teacherProfile: { isNot: null } },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    return { regles, options, option, t, membres, enseignants };
  });
  const { regles, options, option, t, membres, enseignants } = data;
  if (!option || !t)
    return (
      <PageShell>
        <PageHeader title="Préparation et séance de jury" breadcrumbs={fi} />
        <SousNav role={ctx.dbRole} courant="/scolarite/jury" />
        <EmptyState icon={Gavel} title="Aucun semestre à présenter" description="Les UE et les inscriptions d’un semestre sont nécessaires pour préparer un jury." />
      </PageShell>
    );
  const verrouille = !!t.verrou;
  const publie = !!t.verrou?.publieLe;
  const peutDecider = droits.peutSaisirDecisionJury(ctx.dbRole) && regles.modes.validation !== "connecte" && (!verrouille || droits.estPresidentJury(ctx.dbRole));
  const seulementCas = cas === "1";
  const lignes = seulementCas ? t.lignes.filter((l) => l.propose !== "ADM" || l.heuresNonJustifiees >= regles.absences.seuilHeures) : t.lignes;
  const codes = regles.codesJury.map((c) => ({ id: c.code, label: `${c.code} : ${c.label}${c.motifRequis ? " (motif obligatoire)" : ""}` }));
  const colonnes: DataColumn<LigneSemestre>[] = [
    { id: "nom", header: "Étudiant", isRowHeader: true, sortValue: (l) => l.nom, cell: (l) => <><span className="font-medium">{l.nom}</span>{l.amenagements ? <span className="block text-sm text-fg-subtle">Aménagement d’études</span> : null}</> },
    ...t.ues.map<DataColumn<LigneSemestre>>((u) => ({
      id: u.id,
      header: u.code,
      align: "end",
      cell: (l) => {
        const r = l.ues.find((x) => x.ueId === u.id);
        return r ? (
          <span className="flex flex-col items-end gap-1">
            <span><span className="sr-only">{u.code}, moyenne </span>{formaterNombre(r.moyenne)}{r.provisoire ? " (prov.)" : ""}</span>
            <BadgeUE statut={r.statut} />
          </span>
        ) : null;
      },
    })),
    { id: "moy", header: "Moyenne semestre", align: "end", cell: (l) => formaterNombre(l.moyenne) },
    { id: "abs", header: "Heures d’absence non justifiées", align: "end", cell: (l) => formaterNombre(l.heuresNonJustifiees, 1) },
    {
      id: "prop",
      header: "Proposition",
      cell: (l) => (
        <span className="flex flex-col items-start gap-1">
          <BadgeSemestre statut={l.statut} />
          <span>{l.propose ? `${l.propose} : ${regles.codesJury.find((c) => c.code === l.propose)?.label ?? ""}` : "Calcul incomplet"}</span>
        </span>
      ),
    },
    {
      id: "dec",
      header: "Décision du jury",
      cell: (l) =>
        l.decision ? (
          <span className="flex flex-col items-start gap-1">
            <StatusBadge tone="info">{l.decision}{l.decisionLibelle ? ` : ${l.decisionLibelle}` : ""}</StatusBadge>
            {l.decisionMotif ? <span className="text-sm text-fg-muted">Motif : {l.decisionMotif}</span> : null}
          </span>
        ) : (
          <span className="text-fg-muted">Pas encore décidée</span>
        ),
    },
    {
      id: "act",
      header: "Action",
      cell: (l) => (
        <DecisionJury periodId={option.periodId} programId={option.programId} studentId={l.id} etudiant={l.nom} codes={codes} propose={l.propose} actuelle={l.decision} verrouille={verrouille} peutDecider={peutDecider} />
      ),
    },
  ];
  const nbCas = t.lignes.filter((l) => l.propose !== "ADM").length;
  return (
    <PageShell>
      <PageHeader title="Préparation et séance de jury" description="Moyennes, propositions de décision et saisie des décisions. Les décisions restent modifiables jusqu’au verrouillage du procès-verbal." breadcrumbs={fi} />
      <SousNav role={ctx.dbRole} courant="/scolarite/jury" />
      <SemestreSelect options={options.map((o) => ({ id: o.id, label: o.label }))} courant={option.id} chemin="/scolarite/jury" />
      <Card title="Procès-verbal">
        <p className="flex flex-wrap items-center gap-2">
          {publie ? <StatusBadge tone="success">Résultats publiés le {formaterDateHeure(new Date(t.verrou!.publieLe!))}</StatusBadge> : verrouille && t.verrou!.publicationPrevue ? <StatusBadge tone="info">Verrouillé, publication programmée le {formaterDateHeure(new Date(t.verrou!.publicationPrevue))}</StatusBadge> : verrouille ? <StatusBadge tone="info">Verrouillé le {formaterDateHeure(new Date(t.verrou!.verrouilleLe))}, résultats non publiés</StatusBadge> : <StatusBadge tone="neutral">Ouvert : décisions modifiables</StatusBadge>}
        </p>
        {verrouille ? <p className="text-fg-muted">Seul le président du jury peut corriger une décision, avec un motif journalisé.</p> : null}
        <p className="text-fg-muted">Règles appliquées : version {regles.version}. Le procès-verbal ne se verrouille que si le quorum est atteint.</p>
        <JuryActions periodId={option.periodId} programId={option.programId} verrouille={verrouille} publie={publie} peutAgir={droits.peutSaisirDecisionJury(ctx.dbRole)} lectureSeule={regles.modes.validation === "connecte"} />
      </Card>
      <Card title="Composition du jury et quorum">
        <JuryMembres
          periodId={option.periodId}
          programId={option.programId}
          membres={membres.map((m) => ({ id: m.id, userId: m.userId, nom: `${m.user.firstName} ${m.user.lastName}`, president: m.isPresident, present: m.present }))}
          enseignants={enseignants.map((e) => ({ id: e.id, label: `${e.lastName.toUpperCase()} ${e.firstName}` }))}
          quorum={evaluerQuorum(membres.map((m) => ({ present: m.present, president: m.isPresident })), regles.quorumJury)}
          verrouille={verrouille}
          peutAgir={droits.peutSaisirDecisionJury(ctx.dbRole)}
        />
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-fg-muted">
          {nbCas} étudiant{nbCas > 1 ? "s" : ""} sur {t.lignes.length} avec une proposition autre que « ADM : Admis ».
        </p>
        <LinkButton href={`/scolarite/jury?s=${encodeURIComponent(option.id)}${seulementCas ? "" : "&cas=1"}`} variant="secondary">
          {seulementCas ? "Afficher tous les dossiers" : "Afficher seulement les cas à examiner"}
        </LinkButton>
      </div>
      <Tableau label={`Dossiers de jury, ${option.label}`} columns={colonnes} rows={lignes} defaultSort={{ column: "nom", direction: "ascending" }} emptyState={<EmptyState title="Aucun dossier à examiner" description="Tous les étudiants sont proposés admis." headingLevel={2} />} />
      <Glossaire />
    </PageShell>
  );
}
