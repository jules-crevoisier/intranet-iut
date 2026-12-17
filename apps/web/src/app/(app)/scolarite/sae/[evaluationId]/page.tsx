import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, EmptyState, LinkButton, PageHeader, StatusBadge, type DataColumn } from "@/ui";
import { etudiantsEvaluation, peutGererMatiere } from "@/features/scolarite/data";
import { formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { etatRendu, noteEquipe, type EtatRendu } from "@/features/scolarite/sae";
import { CalculerNotes, EquipeForm, GrilleForm, NotationEquipe, RenduForm, SupprimerEquipe } from "@/features/scolarite/SaeForms";
import { Tableau } from "@/features/scolarite/Tableau";
import { AccesRefuse, ChargementPage, PageShell, SousNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "SAÉ – Scolarité" };

export default function Page({ params }: { params: Promise<{ evaluationId: string }> }) {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Contenu params={params} />
    </Suspense>
  );
}

const nombre = (d: unknown) => Number(d);
const fmtDate = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR", { timeZone: "UTC" }) : null);
const fmtInstant = (d: Date) => d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

function BadgeRendu({ e }: { e: EtatRendu }) {
  if (e === "RENDU") return <StatusBadge tone="success">Rendu</StatusBadge>;
  if (e === "RENDU_EN_RETARD") return <StatusBadge tone="warning">Rendu en retard</StatusBadge>;
  if (e === "EN_RETARD") return <StatusBadge tone="danger">Rendu en retard : non remis</StatusBadge>;
  return <StatusBadge tone="neutral">À rendre</StatusBadge>;
}

async function Contenu({ params }: { params: Promise<{ evaluationId: string }> }) {
  const { evaluationId } = await params;
  const ctx = await getContext();
  const role = ctx.dbRole;
  const etudiant = droits.estEtudiant(role);
  const fi = [...fil("SAÉ et projets", "/scolarite/sae"), { label: "Détail", href: `/scolarite/sae/${evaluationId}` }];
  const data = await inTenant(ctx, async (tx) => {
    const ev = await tx.evaluation.findFirst({
      where: { id: evaluationId, organizationId: ctx.organizationId, kind: { in: ["SAE", "PROJET"] } },
      include: { course: { select: { code: true, title: true } } },
    });
    if (!ev) return null;
    const criteres = await tx.gradingCriterion.findMany({ where: { evaluationId, organizationId: ctx.organizationId }, orderBy: { position: "asc" } });
    const equipes = await tx.projectTeam.findMany({
      where: { evaluationId, organizationId: ctx.organizationId, ...(etudiant ? { members: { some: { studentId: ctx.userId } } } : {}) },
      include: { members: { include: { student: { select: { firstName: true, lastName: true } } } }, scores: true },
      orderBy: { name: "asc" },
    });
    if (etudiant) {
      const note = ev.published ? await tx.grade.findUnique({ where: { evaluationId_studentId: { evaluationId, studentId: ctx.userId } } }) : null;
      return { ev, criteres, equipes, note, g: null, libres: [] as { id: string; label: string }[], concernes: 0 };
    }
    if (!droits.peutSaisirNotes(role)) return { refus: true as const };
    const g = await peutGererMatiere(tx, ctx, ev.courseId, { gestion: droits.peutGererToutesMatieres(role) });
    const concernes = await etudiantsEvaluation(tx, ctx.organizationId, ev);
    const pris = new Set(equipes.flatMap((e) => e.members.map((m) => m.studentId)));
    return { ev, criteres, equipes, note: null, g, concernes: concernes.length, libres: concernes.filter((c) => !pris.has(c.id) && !c.demissionnaire).map((c) => ({ id: c.id, label: c.nom })) };
  });
  if (!data || "refus" in data)
    return (
      <PageShell>
        <PageHeader title="SAÉ" breadcrumbs={fi} />
        {data ? <AccesRefuse /> : <EmptyState title="SAÉ introuvable" description="Cette SAÉ n’existe pas ou vous n’en faites pas partie." />}
      </PageShell>
    );
  const { ev, criteres, equipes, note, g, libres, concernes } = data;
  const bareme = ev.maxScore;
  const grille = criteres.map((c) => ({ id: c.id, label: c.label, max: nombre(c.maxPoints) }));
  const noteDe = (e: (typeof equipes)[number]) => noteEquipe(grille, Object.fromEntries(e.scores.map((s) => [s.criterionId, nombre(s.points)])), bareme);
  const nom = (m: (typeof equipes)[number]["members"][number]) => `${m.student.firstName} ${m.student.lastName}`;
  const description = `${ev.course.code} – ${ev.course.title}. Barème ${bareme}${ev.date ? `, remise le ${fmtDate(ev.date)}` : ""}.`;

  if (etudiant) {
    const eq = equipes[0];
    return (
      <PageShell>
        <PageHeader title={ev.title} description={description} breadcrumbs={fi} />
        <SousNav role={role} courant="/scolarite/sae" />
        {!eq ? (
          <EmptyState title="Pas d’équipe" description="Vous n’êtes pas encore dans une équipe pour cette SAÉ." />
        ) : (
          <>
            <Card title={`Mon équipe : ${eq.name}`} headingLevel={2} actions={<BadgeRendu e={etatRendu(ev.date, eq.submittedAt)} />}>
              <ul className="flex flex-wrap gap-x-6 gap-y-1">
                {eq.members.map((m) => (
                  <li key={m.id}>{nom(m)}</li>
                ))}
              </ul>
              {eq.submittedAt ? <p className="text-fg-muted">Rendu déposé le {fmtInstant(eq.submittedAt)}{eq.submissionNote ? ` : ${eq.submissionNote}` : ""}.</p> : null}
              <RenduForm equipeId={eq.id} rendu={!!eq.submittedAt} />
            </Card>
            <Card title="Grille d’évaluation" headingLevel={2}>
              {criteres.length === 0 ? (
                <p className="text-fg-muted">La grille n’est pas encore publiée par l’équipe pédagogique.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {criteres.map((c) => {
                    const s = eq.scores.find((x) => x.criterionId === c.id);
                    return (
                      <li key={c.id} className="flex justify-between gap-4">
                        <span>{c.label}</span>
                        <span className="tabular-nums text-fg-muted">{ev.published && s ? `${formaterNombre(nombre(s.points), 1)} / ${nombre(c.maxPoints)}` : `${nombre(c.maxPoints)} points`}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            {ev.published && note?.value != null ? (
              <Card title="Mon résultat" headingLevel={2}>
                <p className="text-2xl font-semibold tabular-nums">
                  {formaterNombre(nombre(note.value), 2)} / {bareme}
                </p>
                <p className="text-fg-muted">Note de l’équipe : {noteDe(eq) !== null ? `${formaterNombre(noteDe(eq)!, 2)} / ${bareme}` : "non calculée"}. Elle peut être ajustée individuellement par l’équipe pédagogique.</p>
              </Card>
            ) : null}
          </>
        )}
      </PageShell>
    );
  }

  const verrouillee = ev.published || !g?.ok;
  const colonnes: DataColumn<(typeof equipes)[number]>[] = [
    { id: "n", header: "Équipe", isRowHeader: true, cell: (e) => <span className="font-medium">{e.name}</span> },
    { id: "m", header: "Membres", cell: (e) => e.members.map(nom).join(", ") + (e.members.length === 1 ? " (équipe d’un seul étudiant)" : "") },
    { id: "r", header: "Rendu", cell: (e) => <BadgeRendu e={etatRendu(ev.date, e.submittedAt)} /> },
    { id: "s", header: "Note d’équipe", cell: (e) => (noteDe(e) !== null ? `${formaterNombre(noteDe(e)!, 2)} / ${bareme}` : criteres.length ? "Grille incomplète" : "—") },
    {
      id: "a",
      header: "Actions",
      cell: (e) => (
        <div className="flex flex-wrap gap-2">
          <NotationEquipe
            equipeId={e.id}
            nom={e.name}
            verrouillee={verrouillee}
            criteres={criteres.map((c) => ({ id: c.id, label: c.label, max: nombre(c.maxPoints), valeur: e.scores.find((s) => s.criterionId === c.id)?.points.toString() ?? "" }))}
            membres={e.members.map((m) => ({ id: m.studentId, nom: nom(m), modulation: nombre(m.modulation) === 0 ? "" : String(nombre(m.modulation)) }))}
          />
          <SupprimerEquipe equipeId={e.id} nom={e.name} verrouillee={verrouillee} />
        </div>
      ),
    },
  ];
  return (
    <PageShell>
      <PageHeader title={ev.title} description={description} breadcrumbs={fi} />
      <SousNav role={role} courant="/scolarite/sae" />
      {ev.published ? <p className="max-w-3xl rounded-md bg-surface-muted px-4 py-3 text-fg-muted">Les notes sont publiées : la grille et les équipes sont figées. Dépubliez-les depuis la saisie de notes pour les modifier.</p> : null}
      {!g?.ok ? <p className="max-w-3xl rounded-md bg-surface-muted px-4 py-3 text-fg-muted">Vous n’intervenez pas dans cette matière : lecture seule.</p> : null}
      <Card title="Grille d’évaluation" headingLevel={2}>
        <GrilleForm evaluationId={ev.id} texte={criteres.map((c) => `${c.label} = ${nombre(c.maxPoints)}`).join("\n")} verrouillee={verrouillee} />
      </Card>
      <section aria-labelledby="equipes" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="equipes" className="text-lg font-semibold">
            Équipes ({equipes.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            <CalculerNotes evaluationId={ev.id} verrouillee={verrouillee} />
            <LinkButton href={`/scolarite/notes/${ev.id}`} variant="secondary">
              Ouvrir la saisie de notes
            </LinkButton>
          </div>
        </div>
        {libres.length > 0 ? <p className="text-fg-muted">{libres.length} étudiant{libres.length > 1 ? "s" : ""} sans équipe.</p> : null}
        <Tableau label="Équipes" columns={colonnes} rows={equipes} emptyState={<EmptyState title="Aucune équipe" description="Constituez les équipes ci-dessous." headingLevel={3} />} />
      </section>
      {verrouillee ? null : (
        <Card title="Constituer une équipe" headingLevel={2}>
          <EquipeForm evaluationId={ev.id} libres={libres} concernes={concernes} />
        </Card>
      )}
    </PageShell>
  );
}
