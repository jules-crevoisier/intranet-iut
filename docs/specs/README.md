# Spécifications fonctionnelles

Intranet modulaire pour départements d'IUT (nom de travail : intranet-iut). Une seule application, une seule connexion, des modules activables par établissement. Ces documents décrivent ce que le produit fait, pas comment il est codé.

Source : document produit « Intranet de département IUT : analyse et feuille de route » (décembre 2026). Les décisions de cadrage du porteur du projet y sont reprises telles quelles.

## Index

| Fichier | Module | Lot |
| --- | --- | --- |
| [00-socle-et-navigation.md](00-socle-et-navigation.md) | Socle : comptes, SSO, rôles, navigation, tableau de bord, recherche, notifications, audit | 0 |
| [01-referentiel-et-annee.md](01-referentiel-et-annee.md) | Référentiel commun, annuaire central, calendrier, bascule d'année | 0 |
| [02-materiel.md](02-materiel.md) | Matériel : catalogue, emprunts étudiants, gestion | 1 |
| [03-cours.md](03-cours.md) | Cours et documentation pratique | 4 |
| [04-previsionnel-et-services.md](04-previsionnel-et-services.md) | Maquette, fiches matières, progression, services, vacataires, avancement | 2 et 3 |
| [05-contraintes-enseignants.md](05-contraintes-enseignants.md) | Saisie, instruction et validation des contraintes | 2 |
| [06-emploi-du-temps.md](06-emploi-du-temps.md) | Génération, relecture, publication, modifications, diffusion | 2 et 3 |
| [07-salles.md](07-salles.md) | Salles partagées et réservations ponctuelles | 3 |
| [08-scolarite-et-examens.md](08-scolarite-et-examens.md) | Absences, justificatifs, notes, jurys, examens, stages, alternance | 5 |
| [09-administration-et-integrations.md](09-administration-et-integrations.md) | Paramétrage, imports, connecteurs, conformité, facturation | 0 et 6 |

## Principes communs à tous les modules

1. **Imbrication.** Une séance de l'emploi du temps est le point d'entrée : elle mène au cours du jour, au matériel à emprunter, à l'appel, aux notes de l'évaluation associée. Aucun module n'est une île. Chaque spécification liste ses liens entrants et sortants.
2. **Modules activables.** Un module désactivé disparaît de la navigation, et les liens qui menaient vers lui sont masqués, jamais cassés. Aucune donnée n'est perdue à la désactivation.
3. **Multi-tenant.** Trois niveaux : établissement (université), composante (IUT), département. Toute donnée métier porte son organisation. Aucune lecture ni écriture sans filtre d'organisation.
4. **Paramétrage, pas code.** Les règles propres à un département (créneaux, jour sans cours, parcours, codes de matière) sont des données versionnées, jamais du code.
5. **Un seul chemin par tâche courante.** Réserver du matériel en 3 actions, voir sa semaine en 1 clic, trouver une ressource par la recherche globale.
6. **Données fictives.** Aucune donnée personnelle réelle dans les exemples, les jeux de démonstration, les tests ni les captures.

## Conventions de lecture

- Les rôles sont définis une fois ci-dessous. Chaque module donne la matrice de droits : **L** lire, **C** créer, **M** modifier, **S** supprimer ou archiver, **V** valider, **P** publier, **-** aucun accès. « Soi » restreint à ses propres données ; « Dép. » restreint à son département ; « Étab. » à l'établissement.
- Les champs sont décrits par : nom, type, obligatoire (O/N), règles de validation.
- Types : `texte`, `texte long`, `entier`, `décimal`, `booléen`, `date`, `date-heure`, `durée`, `énumération`, `référence` (lien vers un autre objet), `fichier`, `liste`.
- Chaque critère d'acceptation porte un identifiant (ex. MAT-CA-03) et suit « Étant donné / Quand / Alors ».
- Les états des écrans sont toujours décrits : chargement, vide, erreur. Voir les règles transverses au document 00.
- Les points à trancher sont marqués **[Ouvert]**. Ils sont repris en fin de chaque fichier concerné.

## Rôles

| Rôle | Description |
| --- | --- |
| Étudiant | Inscrit dans un département, rattaché à une promotion, un parcours, un groupe TD et un groupe TP. |
| Étudiant alternant | Étudiant avec rythme d'alternance (semaines IUT et semaines entreprise). Voit les deux sans confusion. |
| Étudiant avec aménagements | Étudiant dont un aménagement validé (handicap, sport de haut niveau, salarié) s'applique automatiquement. Ce n'est pas un rôle distinct, c'est un attribut du dossier. |
| Enseignant permanent | Personnel enseignant rattaché à un ou plusieurs départements. |
| Vacataire | Intervenant extérieur ou occasionnel. Accès restreint, usage surtout sur mobile. |
| Responsable de l'emploi du temps | Persona central. Pilote la génération, instruit les contraintes, publie. |
| Responsable de formation | Tient la maquette et la progression, valide les fiches matières. |
| Chef de département | Valide les arbitrages lourds, suit services et budget d'heures. |
| Gestionnaire matériel et salles | Valide les demandes, suit les retours, gère l'inventaire. |
| Secrétariat et scolarité | Absences, justificatifs, notes, jurys, documents. |
| Direction d'IUT | Vue d'ensemble de tous les départements de la composante. |
| Administrateur d'établissement | Paramètre l'établissement : SSO, imports, modules, rôles. |
| Administrateur de la plateforme | Équipe de l'éditeur. Aucun accès aux données métier sans accord journalisé. |

Un utilisateur cumule plusieurs rôles, par département. Exemple : enseignant permanent dans le département A, responsable de formation dans le département B.

## Glossaire

| Terme | Sens |
| --- | --- |
| IUT | Institut universitaire de technologie, composante d'une université. |
| BUT | Bachelor universitaire de technologie, diplôme en 3 ans (BUT1, BUT2, BUT3), 6 semestres. |
| Département | Unité pédagogique d'un IUT, par spécialité de BUT. |
| Spécialité | L'une des 24 spécialités nationales de BUT (par exemple Métiers du multimédia et de l'internet). |
| Parcours | Orientation au sein d'une spécialité, à partir du BUT2 en général. |
| Promotion | Ensemble des étudiants d'une même année de formation et d'une même rentrée. |
| Semestre | Période de formation. Impairs : S1, S3, S5 (automne). Pairs : S2, S4, S6 (printemps). |
| Compétence | Capacité visée par le BUT. Chaque UE y est rattachée. |
| UE | Unité d'enseignement. Dans le BUT, regroupe ressources et SAÉ d'une compétence pour un semestre. La validation se fait par UE. |
| Ressource | Enseignement du BUT apportant des savoirs et savoir-faire. Appelée « matière » dans l'interface par usage courant. |
| Matière | Terme d'interface pour une ressource ou une SAÉ planifiée avec un volume. |
| SAÉ | Situation d'apprentissage et d'évaluation. Projet pédagogique intégrateur, avec rendus et évaluation. |
| PTUT | Projet tuteuré. Projet encadré par un tuteur sur une durée longue. |
| CM | Cours magistral. Toute la promotion, en amphi. |
| TD | Travaux dirigés. Groupe de taille intermédiaire. |
| TP | Travaux pratiques. Petit groupe, souvent en salle équipée. |
| Groupe | Sous-ensemble d'une promotion : groupe TD, groupe TP, demi-groupe. |
| Séance | Un créneau daté de cours (type, matière, groupes, enseignants, salle, horaire). |
| Séance prévue | Séance de la progression, pas encore placée dans le temps. |
| Séance réalisée | Séance tenue, constatée par l'appel ou la déclaration de l'enseignant. |
| Maquette | Description officielle d'une formation : UE, matières, volumes, coefficients. |
| Progression | Ordre prévu des séances d'une matière. |
| Volume | Nombre d'heures (ou de séances) prévu par type d'enseignement pour une matière. |
| HETD | Heure équivalent TD. Unité de décompte du service. 1 h de CM = 1,5 HETD, 1 h de TD = 1 HETD, 1 h de TP = 1 HETD par défaut. Coefficients paramétrables **[Ouvert]**. |
| Service | Volume d'enseignement dû par un enseignant sur l'année, en HETD (par exemple 192 HETD pour un enseignant-chercheur titulaire, valeur paramétrable). |
| Décharge | Réduction de service accordée pour une responsabilité. |
| Vacation | Intervention d'un vacataire, rémunérée à l'heure. |
| FI | Formation initiale (statut étudiant classique). |
| FC | Formation continue (adultes en reprise d'études). |
| Alternance | Formation alternant périodes à l'IUT et périodes en entreprise (contrat d'apprentissage ou de professionnalisation). |
| Apprenti | Étudiant en contrat d'apprentissage, forme d'alternance. |
| Régime | Statut d'inscription : FI, FC, alternance, aménagé. |
| Aménagement | Adaptation validée des conditions d'études ou d'examen (tiers-temps, salle accessible, régime salarié, sportif de haut niveau). |
| Tiers-temps | Majoration d'un tiers de la durée d'une épreuve, accordée sur décision. |
| Justificatif | Pièce déposée par l'étudiant pour justifier une absence. |
| Jury | Instance qui décide de la validation des UE, des semestres et du passage d'année. |
| Rattrapage | Évaluation de remplacement pour une absence justifiée ou un résultat insuffisant. |
| MCC | Modalités de contrôle des connaissances. |
| Bonification | Points ajoutés à une moyenne selon une règle (engagement, sport, langue). |
| EDT | Emploi du temps. |
| ICS | Format standard de calendrier (fichier ou flux d'abonnement) lisible par tous les agendas. |
| SSO | Authentification unique : un seul compte universitaire pour tout. |
| CAS, SAML, OIDC | Protocoles de SSO pris en charge. |
| ENT | Espace numérique de travail de l'université. |
| LDAP | Annuaire d'identités d'un établissement. |
| RGAA, WCAG | Référentiels d'accessibilité (France, international). Cible : RGAA 4 et WCAG 2.2 niveau AA. |
| RGPD | Règlement européen de protection des données personnelles. |
| DPO | Délégué à la protection des données. |
| Tenant | Organisation isolée dans la plateforme : établissement, composante ou département. |
| Solveur | Moteur de calcul qui génère l'emploi du temps (CP-SAT). |
| Brouillon | Résultat d'une génération, non publié, sans effet sur le planning en service. |
| Contrainte dure | Règle qui ne peut jamais être violée dans un planning publié. |
| Contrainte souple | Préférence pondérée, respectée au mieux. |
| Graine | Valeur qui rend une génération rejouable à l'identique. |
| Rapport de vérification | Document listant chaque règle dure contrôlée et chaque dérogation, établi indépendamment du solveur. |
| Dokploy | Outil d'hébergement utilisé pour le déploiement. |
