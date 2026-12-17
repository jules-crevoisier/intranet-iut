# Besoins transverses remontés par les agents (à traiter à l'intégration)

## Salles et administration
- registry.ts : ajouter responsable-edt aux rôles d'administration.
- Navigation : lire OrganizationModule en base (activation réelle des modules), pas le registre statique.
- Schéma : effectif et motif de refus de réservation, règles de partage et priorité, blocages de salle, sites et temps de trajet, connecteurs et clés d'API, versionnage des paramètres.
- Notifications de décision non envoyées.
- Règles de salle par défaut codées dans features/salles/regles.ts : à passer en paramètres.
- Export CSV de l'audit.
- Tableaux serveur (commun/Tableau.tsx) vs DataTable client : unifier (DataTable utilisable côté serveur).

## Cours
- Schéma : statut de version sur CourseSpace (active/archivée/à venir), lien Session -> CoursePage, publication programmée, visibilité département et groupe.
- Démo : créer l'année suivante pour permettre la duplication.
- Liens croisés : matériel doit lire /materiel?famille=…&seance=… ; emploi du temps doit pointer vers /cours/seance/<id>.
- Reste : coloration syntaxique, SAÉ, documentation pratique, import BookStack, commentaires.

## Emploi du temps
- Variables : SOLVER_URL, SOLVER_API_KEY (en-tête X-Solveur-Cle), EDT_ICS_SECRET (obligatoire en prod).
- Révocation ICS stockée dans OrganizationSetting (edt.ics.*) : champ dédié à prévoir.
- Rôle chef de département absent de l'interface (et secrétariat) : à ajouter au registre.
- Liens à harmoniser : cours pointe vers /cours/seance/<id> (pas /cours?seance=), /materiel?seance=, /salles?salle=, /previsionnel?matiere=.
- Annulation de calcul : pas de route d'annulation côté solveur.
- Reste : PDF du rapport, validation chef de département au-delà du seuil, mini-calendrier, vues jour et mois, relecture par lien, rattrapages.

## Scolarité
- registry.ts : ajouter les rôles secrétariat, responsable de formation, chef de département ; ouvrir scolarite aux enseignants.
- Schéma : tables Justification complète (motif, pièce), règles versionnées, verrou de jury, clôture d'appel, rattrapages, aménagements ; statut « absent justifié » ; retard distinct ; code de décision de jury en champ (pas en commentaire) ; publication programmée. Remplacer les stockages provisoires dans OrganizationSetting.
- Reste : stages, SAÉ, annonces, documents officiels, quorum du jury, surveillances et plan de salle, bonification par étudiant.

## Matériel
- Schéma : LoanStatus.ANNULE, type de projet sur Loan, modèle CourseEquipmentNeed (besoin de cours), lieu de retrait lié à la famille ou à une salle. Remplacer les contournements (motif « Annulé », préfixe projectReason, OrganizationSetting materiel.*).
- Seed : règles façon Matos MMI (audiovisuel 24 h, VR et tablettes 168 h, 1 par type d'accessoire), séances futures pour pouvoir déclarer des besoins.
- Liens : compteur d'accueil via countMyOpenLoans ; emploi du temps -> /materiel/emprunter?besoin=<séance>.<famille>.
- Dépendance QR code pour le retrait.
- Reste : prolongation, actions de masse, rappels J-1 et 2 h (tâche planifiée), éditeur de règles, pénalités, statistiques, import CSV, étiquettes QR, emprunt créé par le gestionnaire, remplaçant après panne, alerte de retour, partage entre départements.

## Prévisionnel et contraintes
- Schéma : statuts de fiche À valider et Verrouillée, statuts de contrainte Transmise et Partielle, fenêtres de saisie, décharges, co-enseignement, portée des contraintes (contournés via OrganizationSetting et estimatedImpact.workflow).
- Rôles chef de département et responsable de formation dans l'interface.
- Écran évaluations (7) non réalisé. Coefficients HETD et seuils à confirmer.

## Socle (vague 3)
- features/administration/droits.ts refuse encore le chef de département.
- assertModuleEnabled synchrone ; assertModuleActive (server/guard.ts) pour vérifier la base.
- tabIndex des régions défilantes passé par spread pour la règle jsx-a11y : à remplacer par une désactivation ciblée et commentée (focus clavier des zones défilantes = exigence axe).

## Schéma consolidé (vague 3) : correspondances
Voir le commit « Schéma consolidé ». Matériel : LoanStatus.ANNULE + cancelledAt/cancelReason, Loan.projectKind, CourseEquipmentNeed, EquipmentCategory.pickupRoomId/pickupLocation (copiés sur Loan), LoanRule.bookingUnit/maxItemsPerType. Prévisionnel : Course.status (BROUILLON, A_VALIDER, VALIDEE, VERROUILLEE) + submittedAt/validatedAt/lockedAt…, TeacherConstraint (TRANSMISE, PARTIELLE, scope, retained*, transmitted*), ConstraintWindow, ServiceReduction, CourseStaff.coTeaching. EDT : IcsFeed (epoch, revokedAt). Cours : CourseSpace.status/sourceSpaceId/archivedAt, CoursePage.publishAt, CoursePageAudience, Session.coursePageId, PageVisibility DEPARTEMENTS/GROUPES. Scolarité : Justification (reasonCode, category, document*, complementRequest), Absence.kind/lateMinutes/justificationId, SessionAttendance, MakeUpRequest, JuryLock, JuryDecision.code, Accommodation, GradeStatus.ABSENT_JUSTIFIE, OrganizationSetting.version + SettingRevision. Salles : RoomBooking.attendance/refusalReason/decidedById/seriesId, RoomDepartment.bookingMode/priority, RoomBlock, Site/SiteTravel. Administration : IntegrationConnector.

## Vague 4 : restes
- EDT : moveValidationThreshold (réglage rules) à exposer dans l'administration ; seed des demandes de déplacement ; contraintes de portée restreinte non traduites pour le solveur ; brouillon v1 du seed jugé non conforme (3 violations) par le vérificateur ; replanification, simulation, rattrapages non faits.
- Matériel : type d'exemplaire déduit de la désignation sans « n°k » (à confirmer).
- Salles/admin : ajouter gestionnaire aux rôles d'administration (blocages de salle) ; module notifications nécessaire (décisions de réservation, séances impactées par un blocage) ; salle d'un autre département sans règle = validation manuelle (à confirmer).
- Prévisionnel : secrétariat et vacataires absents du registre pour ce module ; lien Evaluation ↔ ProgressionItem ; déclaration « sans contrainte ».
- Scolarité : recours du chef de département sur un justificatif ; notification de publication programmée (tâche planifiée).

## Vague 5 : défauts du socle à corriger (polissage)
- Console : « unstable value crypto.randomUUID() while prerendering » sur chaque page (src/shell ou src/ui).
- src/ui/Table.tsx impose min-w-max : tableaux larges qui cachent les colonnes d'action ; zone défilante à rendre focalisable avec étiquette.
- DatePicker src/ui : segments de 11,8 px (< 24 px).
- Seed : retrait à 8 h alors que le magasin ouvre à 9 h ; libellé de lieu de retrait redondant ; aucun emprunt à remettre aujourd'hui.
- crypto.randomUUID() pendant le prérendu : vient de withOrganization (transaction Prisma) appelé par getEnabledModuleIdsSafe dans le layout (app). Lire cookies()/connection() avant, ou mettre sous Suspense correctement.
- Dialog src/ui : pas d'assombrissement de l'arrière-plan.
- Solveur : MMI S1 (499 séances) sans solution en 66 s avec limite 1 min ; solution conforme en 108 s avec limite 6 min. Viser une première solution plus rapide (décomposition, paliers) et une limite par défaut adaptée.
- DataTable : conteneur overflow-x-auto sans relative (sr-only absolu fait défiler la page).
- Accueil : identité incohérente (« Bonjour » ≠ menu profil) : le persona mock ne correspond à aucun compte du seed ; première séance sans date.
- Annuaire admin : boutons répétés par ligne, vérifier leur nom accessible.
- React 19 réinitialise <form action> après erreur : scolarité et administration utilisent soumettre/useFormulaire ; vérifier les autres modules.
