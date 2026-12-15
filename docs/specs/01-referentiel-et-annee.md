# 01 - Référentiel commun et cycle d'une année

## Objectif

Fournir une source unique pour chaque donnée partagée : personnes, annuaire central, inscriptions, groupes, parcours, régimes, compétences et UE, calendrier, bâtiments. Outiller le cycle d'une année, de l'ouverture à l'archivage, avec bascule d'année par duplication. Permettre à un IUT entier de partager un annuaire d'enseignants à départements multiples.

## Rôles et droits

| Fonction | Étudiant | Enseignant | Resp. formation | Resp. EDT | Chef dép. | Secrétariat | Direction IUT | Admin étab. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Annuaire / trombinoscope | L (selon consentement) | L (selon consentement) | L | L | L, M (Dép.) | L, M (Dép.) | L, M (IUT) | L, C, M, S (Étab.) |
| Inscriptions, groupes | L (soi) | L (ses groupes) | L (Dép.) | L, M (Dép.) | L, M (Dép.) | L, C, M (Dép.) | L (IUT) | L, C, M (Étab.) |
| Parcours, régimes | L | L | L, M (Dép.) | L | L, M (Dép.) | L, M (Dép.) | L | L, C, M |
| Compétences, UE | L | L | L, M (Dép.) | L | L, M (Dép.) | L | L | L, C, M |
| Calendrier académique | L | L | L | L, M (Dép.) | L, M, V (Dép.) | L | L, M (IUT) | L, C, M (Étab.) |
| Bâtiments, sites | L | L | L | L | L | L | L, M | L, C, M, S |
| Cycle d'année (pilotage) | - | - | L, M (ses étapes) | L, M (ses étapes) | L, C, M, V | L (ses étapes) | L | L |
| Bascule d'année | - | - | - | - | C, V (Dép.) | - | V (IUT) | C |

## Écrans

1. Annuaire central
2. Fiche personne
3. Trombinoscope
4. Promotions, groupes et inscriptions
5. Parcours et régimes
6. Référentiel de compétences et UE
7. Calendrier académique
8. Bâtiments et sites
9. Cycle de l'année (pilotage)
10. Ouverture et bascule d'année
11. Imports du référentiel (renvoi vers 09)

### 1. Annuaire central

- **But** : une seule identité par personne dans tout l'IUT, rattachée à un ou plusieurs départements.
- **Contenu** : tableau de toutes les personnes (nom, prénom, statut, départements, rôles actifs, composante). Filtres : statut (permanent, vacataire, étudiant, personnel), département, rôle, actif ou archivé. Recherche par nom.
- **Actions** : ouvrir une fiche ; créer une personne manuellement (cas hors import) ; fusionner deux fiches en doublon (avec comparaison et confirmation) ; archiver ; rattacher à un département supplémentaire ; exporter la liste (selon droits).
- **États** : vide (« Aucune personne. Importez l'annuaire de votre établissement. » avec bouton vers l'import), chargement, erreur d'import (rapport des lignes rejetées avec motif).

### 2. Fiche personne

- **Contenu** : identité (lecture seule si issue du SSO), statut, rattachements départements avec rôle et période, coordonnées, consentement photo et annuaire, équivalent de service (enseignant, voir 04), régime et groupes (étudiant), aménagements (visibles seulement du secrétariat et de la personne), historique des changements.
- **Actions** : modifier les champs locaux ; ajouter ou retirer un rattachement ; archiver ; enregistrer le consentement.
- **États** : personne archivée (bandeau « Archivée le … »), conflit de modification, erreur de validation en ligne.

### 3. Trombinoscope

- **But** : retrouver visuellement un enseignant ou un étudiant, avec consentement.
- **Contenu** : liste (jamais mosaïque de photos géantes) à lignes denses : photo 48 px facultative, nom, statut, département, groupe. Une personne sans consentement apparaît avec ses initiales et son nom seulement si l'établissement l'autorise, sinon n'apparaît pas.
- **Actions** : filtrer par département, promotion, groupe ; ouvrir la fiche.
- **États** : vide, chargement, erreur.

### 4. Promotions, groupes et inscriptions

- **But** : décrire qui est dans quelle promotion et quel groupe.
- **Contenu** : arbre promotion, parcours, groupe TD, groupe TP, demi-groupes, avec effectifs. Tableau des inscrits par groupe. Affectation en liste avec boutons « Déplacer vers… » (pas de glisser-déposer seul).
- **Actions** : créer un groupe ; affecter un étudiant ; déplacer en masse ; importer un fichier d'inscrits (aperçu et rapport avant validation) ; générer automatiquement des groupes équilibrés en TD et TP à partir de règles (effectif cible, mixité, régimes à répartir) ; verrouiller les groupes (pour le calcul).
- **États** : vide (« Aucune inscription pour cette année. »), groupe sans étudiant (avertissement), effectif au-dessus de la capacité maximale (avertissement, blocage possible par paramètre).

### 5. Parcours et régimes

- **Contenu** : liste des parcours (code, intitulé, spécialité, années où il existe) ; liste des régimes (FI, FC, alternance, aménagé) avec rythme d'alternance rattaché.
- **Actions** : créer, modifier, archiver un parcours ou un régime ; associer un rythme d'alternance (voir calendrier).
- **États** : suppression refusée si des étudiants y sont rattachés (message avec compteur et lien).

### 6. Compétences et UE

- **Contenu** : par spécialité et semestre, compétences, UE rattachées, coefficients, source (référentiel national, Pégase, saisie locale), date de version.
- **Actions** : importer le référentiel national ; ajuster localement (modification marquée comme « locale » avec comparaison à la source) ; historiser.
- **États** : écart avec la source (bandeau « Ce référentiel diffère de la source officielle de 3 éléments »).

### 7. Calendrier académique

- **But** : une seule source pour périodes, vacances, jours fériés, fermetures, examens, périodes de stage, rythmes d'alternance.
- **Contenu** : vue année en liste de périodes par type (avec dates absolues) et vue mensuelle ; numérotation en semaine civile et semaine de formation, toutes deux visibles. Niveaux : établissement, composante, département (héritage avec surcharge explicite).
- **Actions** : ajouter ou modifier une période ; importer un calendrier officiel (ICS ou fichier) ; dupliquer l'année précédente avec décalage de dates ; valider le calendrier (chef de département) ; définir un rythme d'alternance (suite de semaines IUT et entreprise par parcours).
- **États** : chevauchement de périodes de même type (erreur), semaine sans type (avertissement), calendrier non validé (bandeau bloquant pour la génération de l'emploi du temps).

### 8. Bâtiments et sites

- **Contenu** : sites (campus), bâtiments, temps de trajet entre sites en minutes, accessibilité (ascenseur, accès PMR). Les salles sont gérées dans le module 07, qui s'appuie sur cet écran.
- **Actions** : créer, modifier, archiver ; saisir la matrice des temps de trajet.
- **États** : trajet non renseigné entre deux sites utilisés par un même enseignant (avertissement pour le calcul).

### 9. Cycle de l'année

- **But** : donner à chaque étape un responsable, une échéance et un état visible.
- **Contenu** : étapes ordonnées : ouverture de l'année, calendrier validé, maquette, fiches matières, campagne de contraintes, génération et relecture, publication, modifications en cours de semestre, séances réalisées, service fait et heures de vacataires, notes et jurys, archivage. Pour chaque étape : état (À faire, En cours, En retard, Terminé, Bloquée), responsable, échéance, prérequis, lien vers l'écran.
- **Actions** : assigner ; modifier l'échéance (chef de département) ; marquer terminée (avec contrôles automatiques) ; relancer.
- **États** : étape bloquée par prérequis (texte « Bloquée : le calendrier n'est pas validé » avec lien), vide avant ouverture de l'année.

### 10. Ouverture et bascule d'année

- **But** : préparer l'année N+1 sans ressaisie.
- **Contenu** : assistant en 5 étapes : choisir l'année source, choisir ce qui est dupliqué (calendrier, maquette, fiches matières, progression, cours, salles, contraintes types), vérifier les écarts, lancer, relire le rapport.
- **Actions** : lancer la duplication (tâche de fond) ; annuler avant fin ; ouvrir l'année une fois le contrôle passé.
- **Règles** : jamais d'écrasement de l'année source ; les données de personnes (étudiants) ne sont pas dupliquées, seules les structures le sont ; les contraintes des enseignants sont proposées en pré-remplissage, à confirmer.
- **États** : chargement avec progression textuelle, erreur partielle (liste des éléments non dupliqués avec motif), reprise possible.

## Champs

### Personne

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Identifiant d'établissement | texte | O | Unique, non modifiable. |
| Nom, prénom | texte | O | 1 à 100 caractères. |
| Statut | énumération | O | Étudiant, Enseignant permanent, Vacataire, Personnel administratif, Intervenant extérieur. |
| Courriel institutionnel | texte | O | Valide, unique. |
| Date de naissance | date | N | Étudiants seulement, jamais affichée à des tiers. |
| Consentement photo | booléen | O | Défaut : non. Daté et traçable. |
| Consentement annuaire | booléen | O | Défaut : non pour étudiant, oui pour personnel. |
| Rattachements | liste de (département, rôle, début, fin) | O (≥ 1) | Un rattachement actif au moins sauf archivé. |
| Statut de compte | énumération | O | Actif, Suspendu, Archivé. |

### Inscription

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Étudiant | référence | O | |
| Année universitaire | référence | O | |
| Promotion | référence | O | Une seule par année. |
| Parcours | référence | N | Obligatoire si la promotion en comporte. |
| Régime | énumération | O | FI, FC, alternance, aménagé (cumulable avec aménagement). |
| Groupe TD | référence | O | Appartient à la promotion. |
| Groupe TP | référence | O | Sous-groupe du TD si la structure l'impose. |
| Source | énumération | O | Saisie, Import fichier, Pégase, Apogée, ScoDoc. |

### Groupe

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Code | texte | O | Unique dans la promotion, 1 à 10 caractères. |
| Intitulé | texte | O | |
| Type | énumération | O | Promotion, Parcours, TD, TP, Demi-groupe. |
| Parent | référence | N | Cohérent avec le type. |
| Effectif cible, maximum | entier | N | Maximum ≥ cible ≥ 1. |

### Période du calendrier

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Type | énumération | O | Cours, Vacances, Férié, Fermeture, Examens, Stage, Entreprise (alternance), Événement fixe. |
| Début, fin | date | O | Fin ≥ début. Dans l'année. |
| Portée | énumération | O | Établissement, Composante, Département, Parcours, Promotion. |
| Intitulé | texte | O | |
| Verrouillée | booléen | N | Une période verrouillée ne peut plus être modifiée sans motif journalisé. |

### Rythme d'alternance

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Parcours | référence | O | |
| Suite de semaines | liste de (semaine, IUT ou entreprise) | O | Couvre toute l'année. |
| Source | énumération | O | Saisie, Import officiel. |

### Étape du cycle

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Type d'étape | énumération | O | Liste du cycle. |
| Responsable | référence | O | Personne avec droit sur l'étape. |
| Échéance | date | O | Dans l'année, cohérente avec les prérequis. |
| État | énumération | O | À faire, En cours, En retard, Terminé, Bloquée. |

## Parcours principaux

1. **Ouvrir une année** : le chef de département lance l'assistant, choisit l'année source et les objets à dupliquer, vérifie le rapport d'écarts, valide. L'année est créée à l'état « Préparation ». Les étapes du cycle sont générées avec leurs échéances par défaut.
2. **Importer l'annuaire** : l'administrateur d'établissement dépose un fichier ou lance la synchronisation LDAP. Un aperçu liste créations, mises à jour, doublons suspects. Après confirmation, l'import s'exécute et un rapport est conservé.
3. **Inscrire une promotion** : le secrétariat importe la liste des inscrits, vérifie l'aperçu, lance la génération de groupes TD et TP, ajuste à la main, verrouille.
4. **Rattacher un enseignant à un second département** : le chef du second département ouvre la fiche (visible via l'annuaire central), ajoute un rattachement avec rôle et période. L'enseignant est notifié et voit les deux contextes.
5. **Construire le calendrier** : le responsable de l'emploi du temps importe le calendrier officiel, ajoute les événements fixes, définit les rythmes d'alternance, le chef de département le valide.
6. **Fusionner deux doublons** : depuis l'annuaire, sélectionner deux fiches, comparer champ par champ, choisir la valeur retenue, confirmer. Les références (séances, emprunts, notes) sont rattachées à la fiche conservée, l'opération est journalisée.
7. **Archiver une année** : tous les prérequis terminés, le chef de département archive. L'année passe en lecture seule, les cours restent consultables.

## Notifications

| Type | Destinataire | Déclencheur |
| --- | --- | --- |
| Rattachement ajouté ou retiré | Personne | Action d'un chef de département |
| Étape en retard | Responsable, chef de département | Échéance dépassée |
| Échéance proche | Responsable | J-7, J-1 |
| Bascule terminée | Initiateur | Fin de duplication |
| Doublon suspect détecté | Secrétariat, admin | Import |
| Calendrier validé ou modifié après validation | Responsable EDT | Action |

## Liens avec les autres modules

- Tous les modules lisent les personnes, groupes, périodes, bâtiments d'ici. Aucun module ne stocke sa propre liste de personnes.
- 04 consomme les compétences et UE, et produit les fiches matières. 06 consomme calendrier, groupes, rythmes d'alternance. 07 s'appuie sur bâtiments et sites. 08 s'appuie sur inscriptions, régimes, aménagements.
- 09 fournit les imports et connecteurs (LDAP, Pégase, Apogée, ScoDoc) qui alimentent ce module.

## Règles d'accessibilité spécifiques

- Affectation des étudiants aux groupes : interface de liste avec action « Déplacer vers », glisser-déposer facultatif.
- Calendrier : alternative en liste de périodes avec dates absolues. La vue mensuelle porte les rôles de grille et ses cellules ont un nom complet (« mercredi 20 janvier, Vacances »).
- Types de période distingués par libellé et motif, jamais par couleur seule.
- Aperçu d'import : tableau avec en-têtes, lignes en erreur annoncées par texte (« Erreur : courriel invalide »).
- Le trombinoscope fournit toujours un texte alternatif (nom) pour chaque photo, et une version sans photos.

## Cas limites

- Enseignant partagé entre départements d'IUT différents de la même université : une seule identité, rôles par département.
- Étudiant redoublant : deux inscriptions, une par année, historique conservé.
- Étudiant en réorientation en cours d'année : changement de groupe daté, les notes et absences antérieures restent rattachées à l'ancien groupe.
- Changement de régime en cours d'année (passage en alternance) : date d'effet, rythme appliqué à partir de cette date, avertissement sur les séances futures concernées.
- Calendrier modifié après publication de l'emploi du temps : liste des séances impactées et notification au responsable EDT.
- Période qui chevauche deux années universitaires (stage) : rattachée à l'année de début, affichée sur les deux.
- Semaine à 53 en année civile : numérotation de formation indépendante, toujours doublée de la date absolue.
- Import qui échoue à mi-parcours : rien n'est appliqué (transaction), le rapport indique la ligne fautive.
- Personne sans consentement annuaire cherchée par nom : n'apparaît pas pour les étudiants, apparaît pour le personnel seulement.

## Critères d'acceptation

- **REF-CA-01** : Étant donné un enseignant rattaché aux départements A et B, quand le chef du département B ouvre l'annuaire central, alors il voit cette personne une seule fois, avec ses deux rattachements.
- **REF-CA-02** : Étant donné un étudiant sans consentement annuaire, quand un autre étudiant cherche son nom, alors il n'apparaît pas dans les résultats ni dans le trombinoscope.
- **REF-CA-03** : Étant donné un fichier d'inscrits avec 3 lignes invalides sur 100, quand l'import est prévisualisé, alors les 97 lignes valides sont listées, les 3 erreurs sont décrites avec numéro de ligne et motif, et rien n'est appliqué avant confirmation.
- **REF-CA-04** : Étant donné une promotion de 90 étudiants avec effectif cible de 30 par TD, quand la génération de groupes est lancée, alors 3 groupes de 30 plus ou moins 1 sont proposés et les régimes spéciaux sont répartis selon la règle.
- **REF-CA-05** : Étant donné une année N validée, quand la bascule vers N+1 est lancée, alors la maquette, les fiches matières et le calendrier sont dupliqués, aucune donnée de N n'est modifiée et un rapport liste tout élément non dupliqué.
- **REF-CA-06** : Étant donné un calendrier de département non validé, quand le responsable EDT tente de lancer une génération, alors le lancement est refusé avec un message pointant vers la validation du calendrier.
- **REF-CA-07** : Étant donné deux périodes de vacances qui se chevauchent dans la même portée, quand l'utilisateur enregistre, alors l'enregistrement est refusé avec le nom des deux périodes.
- **REF-CA-08** : Étant donné une fusion de deux fiches personne, quand elle est confirmée, alors toutes les références sont rattachées à la fiche conservée et le journal d'audit contient l'opération.
- **REF-CA-09** : Étant donné un alternant, quand il ouvre son calendrier, alors chaque semaine est étiquetée « IUT » ou « Entreprise » en texte, avec la semaine civile et la semaine de formation distinctes.
- **REF-CA-10** : Étant donné un parcours auquel 12 étudiants sont inscrits, quand un gestionnaire tente de le supprimer, alors la suppression est refusée avec le compteur et un lien vers la liste.
- **REF-CA-11** : Étant donné une étape de cycle dont l'échéance est dépassée, quand la date du jour est postérieure, alors son état affiche « En retard » en texte et une notification part au responsable et au chef de département.
- **REF-CA-12** : Étant donné une année archivée, quand un utilisateur tente de modifier un groupe, alors l'écran est en lecture seule et l'API refuse l'écriture.
- **REF-CA-13** : Étant donné un étudiant qui change de groupe le 5 mars, quand on consulte ses notes de février, alors elles restent rattachées à l'ancien groupe.

## Points ouverts

- **[Ouvert]** Règle de priorité entre sources (Pégase, ScoDoc, saisie locale) en cas de conflit de valeur : proposition, la source officielle gagne et l'écart est signalé.
- **[Ouvert]** Conservation des fiches d'étudiants diplômés (durée, anonymisation).
- **[Ouvert]** Coefficients HETD par type, à fixer avec le porteur du projet (voir 04).
