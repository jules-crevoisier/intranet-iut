import type { Metadata } from "next";
import { Suspense } from "react";
import { assertModuleEnabled } from "@/modules/guard";
import { getContext, inTenant } from "@/server/context";
import { Card, Link, PageHeader } from "@/ui";
import { absencesEtudiant, absencesGroupe, fileJustificatifs, listeEvaluations, listeRattrapages, seancesAppel } from "@/features/scolarite/queries";
import { lireRegles } from "@/features/scolarite/data";
import { formaterNombre } from "@/features/scolarite/libelles";
import * as droits from "@/features/scolarite/permissions";
import { ChargementPage, Glossaire, PageShell, SousNav, entreesNav, fil } from "@/features/scolarite/ui-parts";

export const metadata: Metadata = { title: "Scolarité" };

export default function Page() {
  assertModuleEnabled("scolarite");
  return (
    <Suspense fallback={<ChargementPage />}>
      <Accueil />
    </Suspense>
  );
}

interface Tache {
  href: string;
  texte: string;
}

async function Accueil() {
  const ctx = await getContext();
  const role = ctx.dbRole;
  const data = await inTenant(ctx, async (tx) => {
    const regles = await lireRegles(tx, ctx.organizationId);
    const taches: Tache[] = [];
    const chiffres: { label: string; valeur: string; aide?: string }[] = [];
    if (droits.estEtudiant(role)) {
      const a = await absencesEtudiant(tx, ctx, ctx.userId, regles);
      const adeposer = a.lignes.filter((l) => l.deposable).length;
      const rat = await listeRattrapages(tx, ctx, { etudiantId: ctx.userId });
      chiffres.push(
        { label: "Heures d’absence non justifiées", valeur: formaterNombre(a.total.nonJustifiees, 1), aide: `Seuil d’alerte du département : ${regles.absences.seuilHeures} h` },
        { label: "Heures en attente de décision", valeur: formaterNombre(a.total.enAttente, 1) },
      );
      if (adeposer) taches.push({ href: "/scolarite/absences/deposer", texte: `${adeposer} absence${adeposer > 1 ? "s" : ""} à justifier` });
      const compl = a.lignes.filter((l) => l.statut === "COMPLEMENT").length;
      if (compl) taches.push({ href: "/scolarite/absences", texte: `${compl} pièce${compl > 1 ? "s" : ""} complémentaire${compl > 1 ? "s" : ""} demandée${compl > 1 ? "s" : ""}` });
      const repondues = rat.filter((r) => r.etat !== "DEMANDE").length;
      if (repondues) taches.push({ href: "/scolarite/rattrapages", texte: `${repondues} réponse${repondues > 1 ? "s" : ""} à vos demandes de rattrapage` });
    } else {
      if (droits.peutFaireAppel(role)) {
        const s = await seancesAppel(tx, ctx, droits.estSecretariat(role));
        const aFaire = s.filter((x) => !x.clos && !x.annulee).length;
        if (aFaire) taches.push({ href: "/scolarite/appel", texte: `${aFaire} séance${aFaire > 1 ? "s" : ""} sans appel clos` });
      }
      if (droits.estSecretariat(role)) {
        const f = (await fileJustificatifs(tx, ctx)).filter((d) => d.etat !== "DECIDE").length;
        chiffres.push({ label: "Justificatifs à traiter", valeur: String(f) });
        if (f) taches.push({ href: "/scolarite/justificatifs", texte: `${f} justificatif${f > 1 ? "s" : ""} à traiter` });
      }
      if (droits.peutVoirAbsencesGroupe(role)) {
        const g = await absencesGroupe(tx, ctx, regles, role === "ENSEIGNANT" || role === "VACATAIRE");
        const dessus = g.filter((x) => x.auDessus).length;
        chiffres.push({ label: "Étudiants au-dessus du seuil d’alerte", valeur: String(dessus), aide: `Seuil : ${regles.absences.seuilHeures} h non justifiées` });
      }
      if (droits.peutSaisirNotes(role)) {
        const ev = await listeEvaluations(tx, ctx, !droits.peutGererToutesMatieres(role));
        const asaisir = ev.filter((e) => e.etat === "PASSEE" || e.etat === "EN_CORRECTION").length;
        const apublier = ev.filter((e) => e.etat === "NOTEE").length;
        if (asaisir) taches.push({ href: "/scolarite/notes", texte: `${asaisir} évaluation${asaisir > 1 ? "s" : ""} avec des notes à saisir` });
        if (apublier) taches.push({ href: "/scolarite/notes", texte: `${apublier} évaluation${apublier > 1 ? "s" : ""} notée${apublier > 1 ? "s" : ""} à publier` });
        const rat = (await listeRattrapages(tx, ctx, { matiereIds: droits.peutGererToutesMatieres(role) ? null : (await tx.courseStaff.findMany({ where: { organizationId: ctx.organizationId, teacherId: ctx.userId }, select: { courseId: true } })).map((c) => c.courseId) })).filter((r) => r.etat === "DEMANDE").length;
        if (rat) taches.push({ href: "/scolarite/rattrapages", texte: `${rat} demande${rat > 1 ? "s" : ""} de rattrapage` });
      }
    }
    return { taches, chiffres };
  });

  return (
    <PageShell>
      <PageHeader title="Scolarité" breadcrumbs={fil("Accueil", "/scolarite").slice(0, 2)} />
      <SousNav role={role} courant="/scolarite" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="À faire maintenant">
          {data.taches.length === 0 ? (
            <p className="text-fg-muted">Rien à traiter pour le moment.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.taches.map((t) => (
                <li key={t.texte}>
                  <Link href={t.href}>{t.texte}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {data.chiffres.length ? (
          <Card title="En chiffres">
            <dl className="grid gap-4 sm:grid-cols-2">
              {data.chiffres.map((c) => (
                <div key={c.label} className="flex flex-col gap-0.5">
                  <dt className="text-sm text-fg-muted">{c.label}</dt>
                  <dd className="text-2xl font-semibold tabular-nums">{c.valeur}</dd>
                  {c.aide ? <dd className="text-sm text-fg-subtle">{c.aide}</dd> : null}
                </div>
              ))}
            </dl>
          </Card>
        ) : null}
      </div>
      {entreesNav(role).some((e) => e.secondaire) ? (
        <Card title="Autres démarches">
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {entreesNav(role)
              .filter((e) => e.secondaire)
              .map((e) => (
                <li key={e.href} className="flex flex-col">
                  <Link href={e.href} className="font-medium">
                    {e.label}
                  </Link>
                  {e.aide ? <span className="text-sm text-fg-muted">{e.aide}</span> : null}
                </li>
              ))}
          </ul>
        </Card>
      ) : null}
      <Glossaire />
    </PageShell>
  );
}
