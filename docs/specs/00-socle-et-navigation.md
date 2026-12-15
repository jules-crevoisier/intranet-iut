# 00 - Socle et navigation

## Objectif

Fournir ce que tous les modules partagent : un compte unique, des rôles par département, une navigation cohérente, un tableau de bord « ma journée » par rôle, une recherche globale, un centre de notifications, un journal d'audit. Le socle rend l'imbrication possible : une séance, un cours, un emprunt ou une note sont des objets liés, ouvrables depuis n'importe où.

## Rôles et droits

| Fonction | Étudiant | Enseignant | Resp. EDT / formation | Chef dép. | Gestionnaire | Secrétariat | Direction IUT | Admin étab. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Se connecter, voir son profil | L, M (soi) | L, M (soi) | L, M (soi) | L, M (soi) | L, M (soi) | L, M (soi) | L, M (soi) | L, M (soi) |
| Tableau de bord personnel | L | L | L | L | L | L | L | L |
| Tableau de bord de pilotage | - | - | L (Dép.) | L (Dép.) | L (ses domaines) | L (Dép.) | L (IUT) | L (Étab.) |
| Recherche globale | L (ce qu'il peut voir) | idem | idem | idem | idem | idem | idem | idem |
| Notifications : préférences | M (soi) | M (soi) | M (soi) | M (soi) | M (soi) | M (soi) | M (soi) | M (soi) |
| Journal d'audit | - | L (soi) | - | L (Dép.) | - | L (Dép., actions de scolarité) | L (IUT) | L (Étab.) |
| Attribution des rôles | - | - | - | C, M (Dép.) | - | - | C, M (IUT) | C, M, S (Étab.) |
| Activation des modules | - | - | - | - | - | - | L | C, M |

Principe de droit : le plus restrictif gagne. Un droit n'est jamais déduit d'un autre module. Un utilisateur sans rôle dans un département n'y voit rien, même s'il y est enseignant dans un autre.

## Écrans

1. Connexion
2. Choix du contexte (département, rôle, année)
3. Tableau de bord « ma journée »
4. Tableau de bord de pilotage
5. Navigation principale et fil d'Ariane
6. Recherche globale
7. Centre de notifications
8. Préférences de notification
9. Profil et préférences d'affichage
10. Journal d'audit
11. Page « droits insuffisants » et page « module désactivé »
12. Page d'erreur et page de maintenance

### 1. Connexion

- **But** : entrer avec le compte universitaire, sans créer de compte propre.
- **Contenu** : titre de page « Connexion », un bouton « Se connecter avec le compte de mon établissement » (par établissement détecté via le domaine ou un sélecteur), lien d'aide, mention d'accessibilité. Un accès local de secours (identifiant et mot de passe) n'est visible que si l'établissement l'a activé.
- **Actions** : se connecter ; choisir son établissement ; ouvrir l'aide ; afficher la déclaration d'accessibilité.
- **États** : chargement (bouton désactivé, « Redirection en cours »), erreur SSO (message clair : « Votre établissement n'a pas répondu. Réessayez dans quelques minutes. », code d'incident copiable), compte non rattaché (« Votre compte n'est pas encore autorisé. Contactez le secrétariat de votre département. »), compte suspendu.

### 2. Choix du contexte

- **But** : un utilisateur à plusieurs rôles ou départements choisit où il agit.
- **Contenu** : liste des couples département et rôle, année universitaire courante par défaut. Le dernier contexte est présélectionné.
- **Actions** : choisir ; changer de contexte à tout moment depuis la barre supérieure (menu accessible au clavier, annoncé aux lecteurs d'écran).
- **États** : un seul contexte, l'écran est sauté. Aucun contexte : page « droits insuffisants ».

### 3. Tableau de bord « ma journée »

- **But** : répondre à « qu'est-ce que je dois faire ou savoir aujourd'hui ? » en un coup d'œil.
- **Contenu par rôle** :
  - Étudiant : séances du jour dans l'ordre (heure, matière, salle, enseignant, lien « cours du jour », lien « matériel à emprunter »), prochaine évaluation, emprunts en cours et échéances, absences à justifier, dernière note publiée, annonces de sa promotion. Alternant : bandeau « Semaine à l'IUT » ou « Semaine en entreprise » avec les dates.
  - Enseignant : séances du jour avec accès direct à l'appel, besoins en matériel déclarés, contraintes à saisir avant la date limite, état de ses décisions de contraintes, heures réalisées contre service, notes à saisir.
  - Responsable EDT : contraintes à instruire (nombre, plus ancienne), état de la génération en cours, conflits ouverts, modifications à publier.
  - Responsable de formation : fiches matières à valider, modules sans responsable ou sans progression.
  - Chef de département : décisions en attente (au-delà du seuil), services en dépassement ou en sous-service, avancement global.
  - Gestionnaire : demandes à valider, retours attendus aujourd'hui, retards, pannes déclarées.
  - Secrétariat : justificatifs à traiter, notes à publier, jurys à venir.
  - Direction : synthèse par département (état du cycle de l'année).
- **Actions** : chaque ligne est un lien vers l'objet. Une action rapide par ligne quand elle est sûre (accepter une demande simple). Personnaliser l'ordre des blocs.
- **États** : chargement par squelette de la forme finale ; vide : « Rien de prévu aujourd'hui » avec la prochaine échéance ; erreur partielle : le bloc en échec affiche « Impossible de charger ce bloc » et un bouton « Réessayer », les autres restent utilisables.

### 4. Tableau de pilotage

- **But** : suivre le cycle de l'année (voir 01) : étape, responsable, date limite, état.
- **Contenu** : tableau des étapes (ouverture d'année, maquette, campagne de contraintes, génération, publication, séances réalisées, service fait, notes, jurys, archivage) avec état en texte (À faire, En cours, En retard, Terminé), responsable, échéance.
- **Actions** : ouvrir l'écran de l'étape ; relancer le responsable (envoie une notification) ; modifier une échéance (chef de département).
- **États** : vide (année non ouverte : bouton « Ouvrir l'année »), chargement, erreur.

### 5. Navigation principale

- **Contenu** : barre latérale sur ordinateur, menu repliable sur mobile, avec seulement les modules activés et autorisés. Entrées de premier niveau : Accueil, Emploi du temps, Matériel, Cours, Salles, Scolarité, Prévisionnel, Contraintes, Administration, selon droits. Barre supérieure : recherche, notifications, contexte, profil.
- **Règles** : l'entrée active porte `aria-current="page"` et un marqueur visuel non coloré (texte en gras plus pictogramme de position). Le fil d'Ariane montre la hiérarchie (Département, module, objet). Lien d'évitement « Aller au contenu » en premier. Titre de page unique de la forme « Objet - Module - Département ».
- **États** : module désactivé retiré ; nombre d'éléments en attente affiché en texte (« 3 à valider »), jamais seulement par point coloré.

### 6. Recherche globale

- **But** : trouver n'importe quel objet visible : matière, cours, séance, personne, salle, matériel, document, annonce.
- **Contenu** : champ ouvert par le raccourci `/` ou `Ctrl+K`, résultats groupés par type avec intitulé complet (jamais un code seul), département, année. Filtres : type, département, année. Les archives sont exclues par défaut, avec une case « Inclure les archives ».
- **Actions** : ouvrir un résultat ; filtrer ; les 5 dernières recherches. Navigation aux flèches, validation par Entrée, Échap ferme.
- **Règles** : un résultat n'apparaît que si l'utilisateur a le droit de lire l'objet. Les personnes ne sont trouvables que selon les règles de consentement de l'annuaire (voir 01).
- **États** : chargement (squelette), aucun résultat (« Aucun résultat pour « x ». Vérifiez l'orthographe ou élargissez les filtres. »), erreur (« La recherche est indisponible. Réessayez. »).

### 7. Centre de notifications

- **But** : retrouver tout ce que l'application a signalé.
- **Contenu** : liste chronologique, filtrable (non lues, module, importance), chaque entrée avec titre clair, date absolue (« mardi 12 janvier, 14 h 05 »), objet lié, état Lue ou Non lue en texte.
- **Actions** : ouvrir ; marquer comme lue ; tout marquer comme lu (confirmation si plus de 20) ; filtrer.
- **États** : vide (« Aucune notification »), chargement, erreur.

### 8. Préférences de notification

- **Contenu** : tableau des types de notification (voir les sections « Notifications » de chaque module) par canal : dans l'application, courriel, résumé quotidien. Certaines sont obligatoires et non désactivables (décision sur une contrainte, modification d'un emploi du temps publié, rappel de retour de matériel en retard).
- **Actions** : activer ou désactiver ; choisir l'heure du résumé ; enregistrer.
- **États** : enregistrement confirmé par un message vocalisé (`role="status"`), erreur d'enregistrement avec conservation des choix.

### 9. Profil et préférences d'affichage

- **Contenu** : identité (issue du SSO, non modifiable), coordonnées complémentaires, photo (facultative, consentement), langue (français ; autres langues **[Ouvert]**), thème clair, sombre ou automatique, taille de texte, réduction des animations, densité d'affichage.
- **Actions** : modifier les préférences ; demander l'export de ses données ; demander la suppression de ses données facultatives.
- **États** : succès, erreur de validation en ligne.

### 10. Journal d'audit

- **But** : tracer les actions sensibles : notes, décisions de jury, décisions sur contraintes, publication d'emploi du temps, changements de rôle, accès aux justificatifs, exports.
- **Contenu** : tableau (date-heure, auteur, rôle, action, objet, avant et après pour les champs concernés, origine réseau tronquée). Filtres par période, auteur, type d'action, objet.
- **Actions** : filtrer, exporter en CSV (action elle-même journalisée). Aucune modification ni suppression possible, y compris par l'administrateur d'établissement.
- **États** : vide, chargement, erreur ; export volumineux traité en tâche de fond avec notification.

### 11 et 12. Pages d'état

- **Droits insuffisants** : « Vous n'avez pas accès à cette page. » + à qui s'adresser (rôle ayant le droit) + retour à l'accueil.
- **Module désactivé** : « Ce module n'est pas activé pour votre établissement. » + contact de l'administrateur d'établissement.
- **Erreur serveur** : message, identifiant d'incident, bouton « Réessayer ».
- **Maintenance** : date de fin prévue, accès en lecture seule si possible.

## Champs

### Compte utilisateur

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Identifiant d'établissement | texte | O | Unique par établissement, fourni par le SSO, non modifiable. |
| Nom, prénom | texte | O | Fournis par le SSO. 1 à 100 caractères. |
| Courriel institutionnel | texte | O | Format valide, unique par établissement. |
| Courriel secondaire | texte | N | Format valide. Sert aux notifications si l'utilisateur le choisit. |
| Téléphone | texte | N | Format national ou international valide. |
| Photo | fichier | N | JPEG ou PNG, 2 Mo maximum, consentement obligatoire pour l'afficher dans l'annuaire. |
| Statut | énumération | O | Actif, Suspendu, Archivé. |
| Thème | énumération | N | Clair, Sombre, Automatique. Défaut : Automatique. |
| Taille de texte | énumération | N | 100 %, 125 %, 150 %. |
| Mouvement réduit | booléen | N | Défaut : valeur du système. |

### Attribution de rôle

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Utilisateur | référence | O | Existant dans l'annuaire. |
| Rôle | énumération | O | Parmi les rôles du README. |
| Département | référence | O sauf rôles d'établissement | Appartient à l'établissement. |
| Début | date | O | Défaut : aujourd'hui. |
| Fin | date | N | Postérieure au début. |
| Attribué par | référence | O | Rempli par le système. |

### Notification

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Destinataire | référence | O | |
| Type | énumération | O | Défini par module. |
| Titre | texte | O | 5 à 120 caractères, français clair. |
| Corps | texte | O | 400 caractères maximum. |
| Objet lié | référence | O | Lien profond. |
| Importance | énumération | O | Information, À traiter, Urgent. |
| Lue le | date-heure | N | |

## Règles transverses (valables pour tous les modules)

- **Chargement** : squelette de la forme finale au-delà de 300 ms. Jamais de page blanche. Annonce « Chargement en cours » aux lecteurs d'écran.
- **États vides** : phrase d'explication, action possible, pas d'illustration décorative.
- **Erreurs** : en français clair, ce qui s'est passé, ce que l'utilisateur peut faire, jamais un code seul. Les erreurs de formulaire sont listées en tête (`role="alert"`), liées à chaque champ, avec correction proposée.
- **Actions destructrices** : fenêtre de confirmation qui nomme l'objet (« Supprimer le cours « Réseaux, S3 » ? »), bouton principal avec le verbe (« Supprimer »), focus initial sur « Annuler ». Quand c'est possible, annulation pendant 10 secondes en plus de la confirmation, ou corbeille 30 jours.
- **Dates** : toujours en absolu (« mardi 12 janvier 2027 »), jamais seulement relatives. Semaine civile et semaine de formation toujours étiquetées (« Semaine 3 de formation, du 18 au 22 janvier »).
- **Abréviations** : toute abréviation (MCC, UE, HETD) est expliquée par infobulle focalisable et par page de glossaire.
- **Enregistrement** : les formulaires longs gardent un brouillon local et préviennent avant de quitter avec des modifications non enregistrées.
- **Concurrence** : si un objet a changé depuis l'ouverture, l'enregistrement est refusé avec un écran de comparaison, jamais un écrasement silencieux.
- **Tableaux** : en-têtes déclarés, tri annoncé, lignes sélectionnables avec case dont l'étiquette nomme la ligne, actions de masse après sélection.
- **Mobile** : les mêmes tâches que sur ordinateur. Cibles 44 px.

## Parcours principaux

1. **Première connexion** : l'utilisateur ouvre l'application, choisit son établissement, s'authentifie par le SSO, le compte est créé ou rattaché à l'annuaire, le contexte est choisi, le tableau de bord s'affiche.
2. **Connexion d'un compte inconnu** : le SSO réussit, aucun rattachement n'existe, l'écran « Votre compte n'est pas encore autorisé » s'affiche et une notification part aux administrateurs du département indiqué.
3. **Changer de département** : l'utilisateur ouvre le sélecteur de contexte, choisit un autre couple département et rôle, la navigation et le tableau de bord se recomposent.
4. **Suivre un lien profond** : un utilisateur ouvre un lien reçu par courriel, s'authentifie, arrive directement sur l'objet. S'il n'a pas le droit, il voit la page « droits insuffisants » sans fuite d'information sur l'objet.
5. **Rechercher** : `/`, saisie, flèches, Entrée, arrivée sur l'objet.
6. **Gérer ses notifications** : ouvrir le centre, filtrer, ouvrir une notification qui mène à l'objet et la marque comme lue.
7. **Attribuer un rôle** (chef de département) : ouvrir l'administration du département, choisir une personne de l'annuaire, un rôle, une période, enregistrer. Le journal d'audit enregistre l'action et la personne est notifiée.
8. **Exporter ses données** : demande depuis le profil, génération en tâche de fond, notification avec lien de téléchargement valable 7 jours.

## Notifications

| Type | Destinataire | Déclencheur | Canal par défaut |
| --- | --- | --- | --- |
| Compte non rattaché | Admins du département | Connexion d'un inconnu | Application, courriel |
| Rôle attribué ou retiré | Personne concernée | Action de l'admin | Application, courriel |
| Export prêt | Demandeur | Fin de génération | Application |
| Maintenance planifiée | Tous | 48 h avant | Application |
| Échéance de cycle approchant | Responsable de l'étape | J-7 et J-1 | Application, courriel |

Les notifications portent un lien profond et une date absolue. Les courriels n'embarquent jamais de donnée de santé ni de note : seulement « Une note a été publiée » avec le lien.

## Liens avec les autres modules

- Tous les modules déclarent au socle : leurs permissions, leurs types de notification, leurs objets indexables pour la recherche, leurs blocs de tableau de bord, leurs actions d'audit.
- Le socle consomme le référentiel (01) pour les personnes, départements et années, et l'administration (09) pour le SSO, l'activation des modules et les gabarits de rôles.
- La séance (06) est l'objet pivot : le socle sait la rendre dans les listes de recherche, de notification et de tableau de bord avec les mêmes liens vers cours (03), matériel (02), appel (08).

## Règles d'accessibilité spécifiques

- Lien d'évitement au début de chaque page, repères (`header`, `nav`, `main`, `search`), un seul `h1` par page égal au titre de page.
- Le sélecteur de contexte et la recherche sont des composants à clavier complet, annoncés (`aria-expanded`, `aria-activedescendant`).
- Le compteur de notifications est du texte (« 3 notifications non lues ») en plus de tout pictogramme.
- Les mises à jour dynamiques (notification reçue, enregistrement) sont annoncées par une région `aria-live="polite"`, les erreurs par `role="alert"`.
- Le tableau de bord ne dépend d'aucun glisser-déposer : le réordonnancement des blocs a des boutons « Monter » et « Descendre ».
- Zoom 200 % et 400 % en largeur 320 px sans défilement bidirectionnel ni perte de fonction.
- Session : avertissement avant expiration avec possibilité de prolonger, sans perte de saisie.

## Cas limites

- Utilisateur avec deux comptes d'établissements différents : deux identités distinctes, jamais fusionnées automatiquement.
- Changement d'identifiant côté SSO (mariage, correction) : rattachement par identifiant stable, pas par courriel.
- Rôle expirant en pleine session : les droits tombent à la prochaine requête, l'écran affiche « Votre rôle a pris fin », les saisies non enregistrées sont conservées en brouillon local.
- Départ d'un enseignant : compte archivé, ses objets restent attribués avec la mention « ancien intervenant ».
- SSO indisponible : pas de connexion nouvelle, les sessions actives continuent jusqu'à expiration.
- Deux onglets avec deux contextes : chaque onglet garde son contexte, le titre de page le rappelle.
- Notification pour un objet supprimé : le lien mène à une page « Cet élément n'existe plus » avec retour au module.
- Utilisateur mineur ou sous tutelle : hors périmètre fonctionnel, signalé **[Ouvert]** pour la formation continue de lycéens.

## Critères d'acceptation

- **SOC-CA-01** : Étant donné un étudiant rattaché à un département, quand il se connecte par le SSO de son établissement, alors il arrive sur son tableau de bord sans saisir de mot de passe dans l'application.
- **SOC-CA-02** : Étant donné un utilisateur authentifié sans aucun rôle, quand il ouvre une page quelconque, alors il voit « Vous n'avez pas accès à cette page » et aucune donnée métier.
- **SOC-CA-03** : Étant donné un module désactivé pour l'établissement, quand un utilisateur consulte la navigation, alors l'entrée du module est absente et un lien direct affiche la page « module désactivé ».
- **SOC-CA-04** : Étant donné un enseignant avec les rôles A et B dans deux départements, quand il bascule de contexte, alors seules les données du département choisi sont listées partout, recherche comprise.
- **SOC-CA-05** : Étant donné une recherche globale ouverte, quand l'utilisateur tape `x` puis navigue aux flèches et valide par Entrée sans souris, alors l'objet s'ouvre et le titre de page change.
- **SOC-CA-06** : Étant donné deux utilisateurs d'organisations différentes, quand l'un cherche le nom d'un objet de l'autre, alors aucun résultat n'est retourné et aucune requête ne lit de ligne de l'autre organisation.
- **SOC-CA-07** : Étant donné une action sensible (publication de note), quand elle est effectuée, alors le journal d'audit contient auteur, rôle, date-heure, objet, valeur avant et après.
- **SOC-CA-08** : Étant donné une entrée du journal d'audit, quand un administrateur tente de la modifier ou de la supprimer, alors l'opération est impossible depuis l'interface et l'API.
- **SOC-CA-09** : Étant donné un chargement de tableau de bord où un bloc échoue, quand la page s'affiche, alors les autres blocs sont utilisables et le bloc en échec propose « Réessayer ».
- **SOC-CA-10** : Étant donné une notification obligatoire, quand l'utilisateur ouvre ses préférences, alors le canal correspondant ne peut pas être désactivé et le texte explique pourquoi.
- **SOC-CA-11** : Étant donné une page quelconque, quand on la parcourt uniquement au clavier, alors tout contrôle est atteignable, le focus est visible, l'ordre est logique et le lien d'évitement fonctionne.
- **SOC-CA-12** : Étant donné une action destructrice, quand l'utilisateur la déclenche, alors une confirmation nommant l'objet apparaît avec le focus sur « Annuler ».
- **SOC-CA-13** : Étant donné deux utilisateurs qui modifient le même objet, quand le second enregistre après le premier, alors il voit un écran de comparaison et rien n'est écrasé.
- **SOC-CA-14** : Étant donné une date affichée dans l'application, quand on la lit, alors elle comporte jour, mois et année en toutes lettres ou en format absolu et la semaine de formation est étiquetée distinctement de la semaine civile.
- **SOC-CA-15** : Étant donné un lien profond vers un objet interdit à l'utilisateur, quand il l'ouvre, alors il ne voit ni titre ni métadonnée de l'objet.

## Points ouverts

- **[Ouvert]** Langues de l'interface au-delà du français.
- **[Ouvert]** Durée de session et politique de double authentification pour les rôles non administrateurs.
- **[Ouvert]** Politique pour les mineurs en formation continue.
