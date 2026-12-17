# 03 - Cours et documentation pratique

## Objectif

Offrir une plateforme de cours écrite par les enseignants, remplaçant DocMMI : un espace par matière, rangé par semestre et parcours, versionné par année universitaire, relié à l'emploi du temps (la séance mène au contenu du jour), au matériel et aux SAÉ. Une petite documentation pratique (matériel, salles, procédures) vit à part, avec le même éditeur.

**Décision de cadrage** : DocMMI n'est pas de la documentation, c'est un support de cours. Le module s'appelle « Cours ». La documentation pratique est une section distincte. Moodle reste en place là où l'établissement l'utilise pour les rendus et quiz ; le module crée des liens croisés, il ne remplace pas Moodle.

## Rôles et droits

| Fonction | Étudiant | Enseignant (équipe de la matière) | Enseignant (autre) | Resp. formation | Chef dép. | Gestionnaire | Admin étab. |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lire un cours publié | L (selon accès) | L | L (selon accès) | L | L | L | L |
| Lire un brouillon | - | L | - | L | L | - | - |
| Créer, éditer, publier un cours | - | C, M, P | - | C, M, P | M, P | - | - |
| Dupliquer, archiver | - | C, S | - | C, S | C, S | - | - |
| Gérer l'équipe pédagogique d'un cours | - | M (si responsable de la matière) | - | M | M | - | - |
| Définir l'accès (public, dép., promotion, groupe) | - | M, P | - | M, P | M, P | - | - |
| Partager entre départements | - | - | - | V | V | - | - |
| Documentation pratique | L | L | L, C, M (si contributeur) | L, C, M | L, C, M, S | C, M, S (domaine matériel, salles) | C, M, S |
| Commenter | C, M, S (soi) | C, M, S, modérer | - | modérer | modérer | - | - |
| Importer BookStack | - | - | - | - | - | - | C |

## Écrans

1. Accueil des cours (par étudiant, par enseignant)
2. Espace d'une matière
3. Page de cours (lecture)
4. Éditeur de page
5. Versions par année et duplication
6. Équipe pédagogique et accès
7. Cours du jour (depuis une séance)
8. SAÉ : énoncé, rendus, grille
9. Documentation pratique
10. Recherche dans les cours
11. Import BookStack
12. Liens Moodle

### 1. Accueil des cours

- **But** : retrouver ses cours.
- **Contenu étudiant** : « Aujourd'hui en cours » (cours du jour des séances), ses matières du semestre courant, ses SAÉ en cours, derniers contenus publiés. **Contenu enseignant** : ses matières, brouillons en cours, pages modifiées récemment, commentaires à traiter.
- **Actions** : ouvrir une matière ; créer un cours ; reprendre un brouillon.
- **États** : vide (étudiant sans inscription : « Vous n'êtes inscrit à aucune matière. Contactez votre secrétariat. »), chargement, erreur.

### 2. Espace d'une matière

- **But** : l'espace complet d'une matière pour une année : chapitres, séances, TD, TP, ressources, SAÉ liées.
- **Contenu** : en-tête (code et intitulé complets, semestre, parcours, année, version active), sommaire en arbre, indicateur de publication (Publié, Brouillon, Programmé le …), équipe pédagogique, objectifs d'apprentissage, lien vers la fiche matière (04). Pour l'étudiant, progression de lecture (pages lues sur total).
- **Actions** : ouvrir une page ; réordonner le sommaire (boutons Monter, Descendre, Déplacer vers) ; créer chapitre ou page ; changer d'année (archives) ; abonnement aux modifications.
- **États** : espace vide pour l'enseignant (« Ce cours est vide. Commencez par un chapitre ou dupliquez l'année précédente. »), aucun contenu publié pour l'étudiant (« Le contenu sera publié par l'équipe pédagogique. »), année archivée (bandeau « Version archivée de l'année 2025-2026. Version active : … » avec lien).

### 3. Page de cours (lecture)

- **Contenu** : titre, type (Cours, TD, TP, Énoncé de SAÉ, Corrigé, Révision, Ressource), contenu riche (texte, code avec coloration, images avec texte alternatif, vidéos avec sous-titres, formules, encadrés, fichiers), sommaire de la page, précédent et suivant, date de dernière modification, auteur, matériel cité avec bouton d'emprunt (02), séances liées.
- **Actions** : marquer comme lu ; imprimer ou exporter en PDF ; copier le lien vers un titre ; commenter ; signaler une erreur ; activer le mode sombre ; ajuster la taille du texte.
- **États** : corrigé non encore publié (« Corrigé disponible à partir du … »), page retirée, accès refusé, chargement (squelette de texte), erreur.

### 4. Éditeur de page

- **But** : écrire et publier sans quitter l'application.
- **Contenu** : éditeur riche avec mode Markdown, barre d'outils, blocs : titre, paragraphe, liste, tableau, code (langage au choix), image (texte alternatif obligatoire), vidéo (sous-titres demandés), fichier à télécharger, formule, encadré (Information, Attention, Astuce, Exemple), bloc « Matériel à emprunter », bloc « Séance liée », lien vers une autre page. Panneau latéral : métadonnées (type, objectifs, durée estimée, mots-clés, liaison à une séance de la progression), statut, historique.
- **Actions** : enregistrer automatiquement ; publier ; programmer une publication à date (corrigé) ; passer en brouillon ; prévisualiser en mode étudiant ; co-édition avec présence visible des autres éditeurs et résolution de conflit par bloc ; restaurer une version ; commenter en marge.
- **États** : enregistrement en cours (texte), échec (brouillon local conservé, nouvelle tentative), conflit (deux modifications du même bloc : comparaison), alertes d'accessibilité bloquant la publication si une image n'a pas de texte alternatif.

### 5. Versions par année et duplication

- **But** : un cours versionné par année, une seule version active visible des étudiants.
- **Contenu** : liste des versions (année, statut Active, Brouillon, Archivée), différences de contenu, pages ajoutées ou supprimées.
- **Actions** : dupliquer l'année précédente (avec choix : tout, structure seule, sans corrigés) ; activer une version ; archiver sans supprimer ; comparer deux versions.
- **Règles** : activer une version archive automatiquement la précédente. Un cours archivé reste lisible par ses auteurs et par les étudiants de l'année concernée.
- **États** : duplication en cours (progression), erreur partielle.

### 6. Équipe pédagogique et accès

- **Contenu** : liste de l'équipe avec rôle (Responsable, Auteur, Relecteur), niveau d'accès du cours (Public, Réservé au département, Promotion, Parcours, Groupe), partages (autres départements ou IUT), contenus à accès restreint dans un cours.
- **Actions** : ajouter ou retirer un membre (issu de l'équipe de la matière en 04 par défaut) ; définir l'accès ; partager.
- **États** : un cours sans responsable est signalé (« Ce cours n'a pas de responsable »).

### 7. Cours du jour

- **But** : depuis une séance (06), arriver directement au contenu du jour.
- **Contenu** : page ou chapitre rattaché à la séance via la progression, objectifs de la séance, matériel à emprunter, énoncé du TD ou du TP, ressources à apporter, devoirs, état de publication. Pour l'enseignant, bouton « Préparer cette séance » qui ouvre l'éditeur.
- **Actions** : ouvrir la page ; emprunter du matériel ; ouvrir l'appel (08) pour l'enseignant ; passer à la séance précédente et suivante.
- **États** : aucun contenu lié (« Aucun contenu n'est rattaché à cette séance. » ; enseignant : « Lier une page »), contenu en brouillon (enseignant seul).

### 8. SAÉ

- **Contenu** : énoncé, calendrier (dates de rendu), équipes (composition, tuteur), rendus (dépôt de fichiers ou lien), grille d'évaluation par critère, ressources associées, liens vers les notes (08).
- **Actions** : étudiant : déposer un rendu avant la date limite, voir sa grille ; enseignant : composer les équipes, ouvrir la grille, noter par critère, commenter ; responsable : publier les résultats.
- **États** : date limite dépassée (dépôt possible seulement si l'enseignant le permet, mention « en retard »), grille non publiée.

### 9. Documentation pratique

- **But** : fiches matériel, salles, procédures, tutoriels techniques, hors cours.
- **Contenu** : arborescence par domaine (Matériel, Salles, Outils, Procédures, Vie de département), pages éditées avec le même éditeur, propriétaire de chaque page, date de revue.
- **Actions** : créer, modifier, archiver ; demander une relecture ; marquer « à revoir » ; rattacher une page à une fiche matériel (02) ou une salle (07).
- **États** : page non revue depuis plus de 12 mois (bandeau texte, notification au propriétaire).

### 10. Recherche dans les cours

- **Contenu** : recherche plein texte, filtres : matière, semestre, parcours, année, type de page, mot-clé, département. Extraits avec surlignage non uniquement coloré (texte en gras). Version active par défaut.
- **États** : aucun résultat avec suggestions (retirer un filtre), chargement, erreur.

### 11. Import BookStack

- **Contenu** : assistant en 4 étapes : connexion à l'instance (URL, jeton fourni par l'administrateur), choix des étagères et livres, association à la structure (matière, semestre, année), aperçu des doublons et archives détectés (livres nommés BACKUP, OLD, versions par année).
- **Actions** : importer en brouillon ; fusionner des doublons ; marquer comme archivé ; rapport d'import téléchargeable.
- **États** : image ou fichier non récupérable (liste dans le rapport), conversion partielle d'une page (signalée), reprise après interruption.

### 12. Liens Moodle

- **Contenu** : association d'une matière à un cours Moodle (URL ou identifiant), liens affichés sur l'espace de matière pour « Rendus et quiz sur Moodle ».
- **Actions** : associer, dissocier.
- **États** : lien invalide (test de connectivité à l'enregistrement).

## Champs

### Cours (espace d'une matière pour une année)

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Matière | référence (fiche matière, 04) | O | Une version Active par matière et année. |
| Année universitaire | référence | O | |
| Statut de version | énumération | O | Brouillon, Active, Archivée. |
| Accès | énumération | O | Public, Département, Promotion, Parcours, Groupe. Défaut : Promotion. |
| Équipe | liste de (personne, rôle) | O | Au moins un Responsable. |
| Description | texte long | N | Recommandé pour la recherche, avertissement si vide. |
| Lien Moodle | texte | N | URL valide. |

### Page

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Titre | texte | O | 3 à 150 caractères. Unique parmi les frères. |
| Type | énumération | O | Cours, TD, TP, Énoncé de SAÉ, Corrigé, Révision, Ressource. |
| Contenu | texte riche | O pour publier | |
| Chapitre parent | référence | N | |
| Ordre | entier | O | Défini par l'éditeur. |
| Séance de progression liée | référence | N | Appartient à la même matière. |
| Mots-clés | liste | N | Jusqu'à 10 ; suggestions depuis un vocabulaire du département. |
| Objectifs d'apprentissage | liste de textes | N | |
| Durée estimée de lecture | durée | N | Calculée si vide. |
| Publication | énumération | O | Brouillon, Publié, Programmé. |
| Date de publication | date-heure | O si Programmé | Future. |
| Accès propre | énumération | N | Remplace l'accès du cours. Plus restrictif ou égal. |

### Média

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Fichier | fichier | O | Taille maximale paramétrable, types autorisés, analyse antivirus. |
| Texte alternatif | texte | O pour image | 3 à 250 caractères, ou case « image décorative » justifiée. |
| Sous-titres | fichier | N | Recommandé pour vidéo, avertissement si absent. |

### Rendu de SAÉ

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| SAÉ | référence | O | |
| Équipe | référence | O | |
| Fichiers ou lien | liste | O | Taille et types autorisés. |
| Date de dépôt | date-heure | O | Système. |
| En retard | booléen | O | Calculé. |

### Page de documentation pratique

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Domaine | énumération | O | Matériel, Salles, Outils, Procédures, Vie de département. |
| Propriétaire | référence | O | |
| Date de dernière revue | date | O | Défaut : date de création. |
| Objet lié | référence | N | Famille de matériel ou salle. |

## Parcours principaux

1. **Suivre le cours du jour (étudiant)** : « ma journée », ligne de séance, « Cours du jour », lecture, marquer comme lu.
2. **Préparer une séance (enseignant)** : ouvrir la séance, « Préparer », écrire la page, la lier à la séance, déclarer un besoin de matériel (02), publier à date.
3. **Reprendre l'année précédente** : ouvrir la matière, « Dupliquer l'année précédente », choisir le périmètre, relire, activer la nouvelle version, l'ancienne passe en archivée.
4. **Publier un corrigé à date** : page de type Corrigé, programmer la publication après l'évaluation (08).
5. **Co-écrire un cours** : plusieurs enseignants éditent des chapitres différents, la présence est affichée, un conflit sur un bloc donne un écran de comparaison.
6. **Migrer depuis BookStack** : administrateur lance l'import, associe aux matières, relit les doublons signalés, importe en brouillon, les enseignants relisent et publient.
7. **Remettre une SAÉ** : l'étudiant ouvre l'énoncé, dépose le rendu avant la date limite, voit la confirmation avec date, reçoit sa grille après publication.
8. **Faire vivre la documentation pratique** : le gestionnaire met à jour une fiche, la relie à l'équipement, le propriétaire reçoit une alerte de revue annuelle.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Nouveau contenu publié | Étudiants abonnés | Publication | Non |
| Corrigé disponible | Étudiants de la promotion | Publication programmée | Non |
| Commentaire sur une page | Auteur, équipe | Nouveau commentaire | Non |
| Demande de relecture | Relecteur | Action | Oui |
| Modification d'un cours par un co-auteur | Équipe | Publication | Non |
| Date limite de rendu proche | Étudiants concernés | J-3, J-1 | Oui |
| Rendu déposé | Enseignant | Dépôt | Non |
| Page à revoir | Propriétaire | 12 mois sans revue | Non |
| Import terminé | Initiateur | Fin | Oui |

## Liens avec les autres modules

- **06 Emploi du temps** : la séance ouvre le cours du jour ; la page est liée à une séance de progression (04) ; une séance déplacée garde son contenu.
- **04 Prévisionnel** : la matière et sa progression structurent l'espace ; les objectifs d'apprentissage se synchronisent avec la fiche matière.
- **02 Matériel** : bloc « matériel à emprunter » avec bouton de réservation ; tutoriels liés aux fiches.
- **08 Scolarité** : SAÉ, évaluations et notes ; un corrigé est programmé après la date d'évaluation.
- **07 Salles** : documentation pratique d'une salle liée à sa fiche.
- **00 Socle** : recherche globale, notifications, audit des changements de droits d'accès.
- **09 Administration** : import BookStack, liaison Moodle.

## Règles d'accessibilité spécifiques

- Publication bloquée tant qu'une image informative n'a pas de texte alternatif, qu'un titre saute un niveau, ou qu'un tableau n'a pas d'en-tête (contrôle automatique avec liste des corrections).
- L'éditeur est utilisable au clavier et au lecteur d'écran : barre d'outils navigable, raccourcis documentés, annonces d'insertion.
- Vidéos : sous-titres recommandés, avertissement visible à l'enseignant ; lecture sans lecture automatique.
- Blocs de code : copie au clavier, contraste de coloration conforme 4,5:1 en clair et en sombre.
- Mode sombre, taille de texte réglable, espacement de lecture, lisibilité mobile à 320 px.
- Les liens d'auteur ne sont pas répétés par ligne : une mention d'auteur par page, avec nom accessible unique (corrige un défaut de DocMMI).
- Réordonnancement du sommaire sans glisser-déposer obligatoire.
- Les formules ont une alternative textuelle.

## Cas limites

- Deux enseignants modifient la même page hors ligne : conflit résolu bloc par bloc à la reconnexion.
- Matière sans fiche (non importée) : création d'un cours impossible, lien vers la création de la fiche.
- Matière partagée entre deux départements : un seul cours, accès ouvert aux deux promotions, équipe mixte.
- Étudiant redoublant : accès à la version de l'année de son inscription active et aux archives de l'année précédente.
- Un cours modifié après publication d'une évaluation : l'historique conserve ce que l'étudiant a vu à chaque date.
- Fichier volumineux ou refusé : message précis (type ou taille), reprise possible.
- Page supprimée alors que des séances y renvoient : suppression refusée avec liste des séances, ou délie les séances sur confirmation.
- Contenu importé avec images cassées : listé dans le rapport, remplacé par un bloc « Image manquante » visible seulement de l'équipe.
- Droit d'auteur : option « droits de diffusion » par fichier (usage interne seulement), avertissement avant partage externe.
- Cours public (hors authentification) : jamais de corrigé non publié, pas de commentaire, pas de données personnelles.

## Critères d'acceptation

- **COU-CA-01** : Étant donné une séance liée à une page publiée, quand l'étudiant du groupe ouvre sa séance, alors le bouton « Cours du jour » mène à cette page en un clic.
- **COU-CA-02** : Étant donné deux versions d'un cours pour 2025 et 2026, quand un étudiant de 2026 recherche un mot, alors seule la version active apparaît par défaut.
- **COU-CA-03** : Étant donné un cours de l'année précédente, quand l'enseignant le duplique pour l'année en cours, alors la nouvelle version est en brouillon avec les mêmes pages, l'ancienne reste inchangée et aucune version n'est visible des étudiants avant activation.
- **COU-CA-04** : Étant donné une image sans texte alternatif, quand l'enseignant publie, alors la publication est refusée avec la liste des images à corriger.
- **COU-CA-05** : Étant donné un corrigé programmé pour le 20 janvier à 14 h, quand un étudiant l'ouvre le 20 janvier à 13 h 59, alors il voit « Corrigé disponible à partir du 20 janvier à 14 h » et aucun contenu.
- **COU-CA-06** : Étant donné un cours dont l'accès est limité au groupe TD 2, quand un étudiant du groupe TD 1 ouvre le lien, alors il voit « droits insuffisants » sans titre.
- **COU-CA-07** : Étant donné deux auteurs éditant des blocs différents de la même page, quand ils enregistrent, alors les deux modifications sont conservées ; sur le même bloc, un écran de comparaison s'affiche.
- **COU-CA-08** : Étant donné un import BookStack contenant « Réseaux 2025 » et « Réseaux 2026 », quand l'import est analysé, alors les deux sont rattachés à deux années distinctes, une seule marquée Active, l'autre Archivée, et un livre « BACKUP » est proposé à l'archivage.
- **COU-CA-09** : Étant donné une page citant du matériel, quand l'étudiant clique sur « Emprunter », alors l'assistant d'emprunt (02) s'ouvre avec la famille pré-sélectionnée.
- **COU-CA-10** : Étant donné une page de documentation pratique non revue depuis 12 mois, quand la date est atteinte, alors le propriétaire est notifié et la page affiche « À revoir depuis le … ».
- **COU-CA-11** : Étant donné une page longue, quand un lecteur d'écran la parcourt, alors la hiérarchie de titres est continue et un seul nom d'auteur accessible est annoncé.
- **COU-CA-12** : Étant donné une SAÉ avec date limite, quand un étudiant dépose après l'échéance, alors le rendu est refusé si la règle l'interdit, sinon marqué « en retard » en texte.
- **COU-CA-13** : Étant donné un cours sans responsable, quand le responsable de formation ouvre le contrôle qualité (04), alors ce cours y figure avec un lien de correction.
- **COU-CA-14** : Étant donné un cours archivé, quand un enseignant tente de le modifier, alors l'édition est refusée tant que la version n'est pas restaurée en brouillon.

## Points ouverts

- **[Ouvert]** Quotas de stockage par organisation et formats vidéo acceptés (hébergement interne ou lien externe).
- **[Ouvert]** Politique de licence des supports (droits de diffusion, réutilisation entre établissements).
- **[Ouvert]** Cours publics hors authentification : souhaité ou non pour la vitrine du département.
- **[Ouvert]** Profondeur de l'intégration Moodle (liens seuls, ou synchronisation des notes de quiz).
