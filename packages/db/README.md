# @nexus/db

Schéma PostgreSQL multi-tenant de l'intranet (Prisma 7 + `@prisma/adapter-pg`), migrations, politiques Row Level Security et données de démonstration **fictives**. Package pnpm autonome (pas encore de workspace à la racine).

## Démarrage

```bash
pnpm install                 # installe et génère le client (src/generated, ignoré par git)
pnpm db:up                   # Postgres 17 sur localhost:5433 (docker compose)
pnpm db:migrate              # applique les migrations (init + rls)
pnpm db:seed                 # données de démonstration (vide puis recrée tout)
pnpm db:verifier             # contrôles : comptages et isolation RLS
pnpm db:validate             # prisma validate
```

`.env` (copié de `.env.example`) :

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | propriétaire du schéma : migrations et seed (contourne la RLS) |
| `APP_DATABASE_URL` | rôle `intranet_app`, soumis à la RLS : **celui qu'utilise l'application** |

## Utilisation depuis l'application

```ts
import { withOrganization } from '@nexus/db';

const cours = await withOrganization(organizationId, (tx) =>
  tx.course.findMany({ where: { organizationId, departmentId } }),
);
```

`withOrganization` ouvre une transaction et exécute `set_config('app.organization_id', id, true)` : la RLS ne laisse alors voir et écrire que les lignes de cet établissement. Sans tenant fixé, aucune ligne n'est visible. Garder aussi le filtre `organizationId` dans les requêtes (règle du dépôt) : la RLS est un filet, pas un substitut. Le client exporte aussi `db()`, `createClient(url)`, tous les modèles, énumérations et types Prisma. Le package est exposé en TypeScript source (`src/index.ts`) : `transpilePackages: ['@nexus/db']` côté Next.js.

## Multi-tenant et RLS

- Tenant = **établissement racine**. Toute table métier porte `organizationId` = id de la racine. Composante et département se retrouvent via `departmentId` ou `scopeId` (nœud de l'arbre `Organization`).
- `prisma/rls.sql` active la RLS sur **toute table ayant une colonne `organizationId`** (boucle dynamique, idempotente) : politique `USING` et `WITH CHECK` sur `"organizationId" = current_setting('app.organization_id')`. `AuditLog` est en ajout seul (ni UPDATE ni DELETE).
- Une copie du fichier est la migration `*_rls`. Après une migration qui ajoute une table : rejouer `pnpm db:rls` et reporter le contenu dans une nouvelle migration (`prisma migrate dev --create-only`).
- Le propriétaire et les superutilisateurs contournent la RLS. En production, créer `intranet_app` (mot de passe fort, `NOBYPASSRLS`) avant `migrate deploy`.

## Schéma des entités

```
Organization (établissement > composante > département)  ── OrganizationModule, OrganizationSetting
   └─ Membership (rôle par nœud) ── User ── TeacherProfile | StudentProfile  (SSO : ssoProvider + ssoSubject)

RÉFÉRENTIEL
AcademicYear ── Period (semestre) ── TeachingUnit (UE) ── Competency
      │              Program (diplôme > parcours)
      ├─ CalendarEvent (férié, vacances, fermeture, examen, semaine entreprise)
      ├─ Group (promotion > TD > TP) ── EnrollmentGroup ── Enrollment (régime, aménagements) ── User
      └─ Room ── RoomDepartment (partage entre départements)

PRÉVISIONNEL
Course (matière, volumes CM/TD/TP/PTUT, statut)
   ├─ CourseCoefficient ── TeachingUnit
   ├─ CourseStaff (intervenant, volumes, responsable) ── User
   ├─ ProgressionItem ── ProgressionDependency
   ├─ CourseRequirement (salle, équipement, matériel)
   └─ PlacementWish

CONTRAINTES
TeacherConstraint (statut du circuit, dure/préférence, poids, impact) ── ConstraintDecision (auteur, motif, date)

EMPLOI DU TEMPS
TimetableDraft (version, graine, moteur, rapport JSON, indicateurs)
   └─ Session (matière, type, début/fin, salle, statut brouillon/publiée/annulée)
         ├─ SessionGroup, SessionTeacher
         └─ SessionChange (historique + notifiedAt)
RoomBooking (réservation ponctuelle d'une salle)

MATÉRIEL
EquipmentCategory ── LoanRule (durée max, délai, créneaux)
   └─ EquipmentItem (n° d'inventaire, état, accessoires) ── EquipmentIncident
Loan (emprunteur, départ/retour, statut, motif, séance liée) ── LoanItem ── EquipmentItem

COURS
CourseSpace (1 par matière, donc par année) ── CoursePage (arbre, Markdown, version, visibilité)
   ├─ CoursePageVersion (historique)
   └─ Attachment (métadonnées ; fichier dans le stockage objet)

SCOLARITÉ
Evaluation ── Grade │ Absence ── Justification (décision seule) │ SemesterResult ── UeResult, JuryDecision │ Internship

TRANSVERSE
Notification │ AuditLog (ajout seul)
```

## Conventions

- Identifiants `cuid()`, `createdAt`/`updatedAt` partout, instants en `timestamptz`, dates calendaires en `date`.
- Heures de journée en minutes depuis minuit (`startMinute`, `endMinute`), jours de semaine 1 (lundi) à 7.
- Données personnelles : seul le strict nécessaire. `Justification` ne garde que la décision ; `TeacherConstraint.attachmentKey` et `Attachment.storageKey` pointent vers un stockage objet séparé.
- Réglages de l'organisation : `OrganizationSetting` (clés `timeSlots`, `vocabulary`, `rules`). Un module activé sur un nœud vaut pour ses descendants sauf entrée `enabled = false`.

## Consolidation du schéma (migrations `consolidation*`)

Remplace les contournements des modules : statut de prêt `ANNULE`, `Loan.projectKind` et lieu de retrait, `CourseEquipmentNeed`, statuts de fiche et de contrainte, `ConstraintWindow`, `ServiceReduction`, co-enseignement, portée des contraintes, `Session.coursePageId`, `CoursePageAudience`, `Justification` complète, `MakeUpRequest`, `JuryLock`, `SessionAttendance`, `Accommodation`, `Site` et `SiteTravel`, `RoomBlock`, `IcsFeed`, `IntegrationConnector` (sans secret en clair), `SettingRevision`. Après chaque migration qui ajoute des tables : copier `prisma/rls.sql` dans une migration `*_rls_*` dédiée.

## Données de démonstration

Un établissement (tous les modules activés), un IUT, deux départements, 20 enseignants, 150 étudiants, 9 comptes de démonstration (un par rôle, `ssoSubject` = `demo-<rôle>`, listés à la fin du seed), deux années (2026-2027 courante, 2027-2028 non courante), maquette de 12 matières avec fiches aux 5 statuts, 14 contraintes à 8 statuts, séances publiées de septembre 2026 et de décembre 2026 à janvier 2027, 13 salles sur 2 sites, 49 éléments de matériel avec règles façon Matos MMI, besoins de cours, 9 prêts (tous statuts), espaces de cours et pages liées aux séances, absences et justificatifs, rattrapages, jury, flux ICS, connecteurs. Tout est généré par `@faker-js/faker` (locale fr, graine fixe), adresses en `@demo.invalid`.
