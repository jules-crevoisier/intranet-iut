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
