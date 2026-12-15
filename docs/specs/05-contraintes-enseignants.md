# 05 - Contraintes des enseignants

## Objectif

Permettre aux enseignants de déclarer leurs contraintes (indisponibilités, préférences, jours sans cours, plafonds, regroupements) dans une fenêtre de saisie, avec un circuit d'instruction toujours obligatoire. **Aucune contrainte n'entre dans la génération sans décision motivée.** Le responsable de l'emploi du temps instruit ; le chef de département décide au-delà d'un seuil configurable. L'enseignant sait toujours où en est sa demande et pourquoi une décision a été prise.

Une demande excessive (par exemple aucun cours le mercredi toute la journée) peut être refusée, réduite ou négociée.

## Rôles et droits

| Fonction | Enseignant | Vacataire | Resp. EDT | Chef dép. | Resp. formation | Secrétariat | Direction IUT |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ouvrir ou fermer une fenêtre de saisie | - | - | C, M | M (dérogation) | - | - | - |
| Saisir ses contraintes | C, M, S (soi, brouillon) | C, M, S (soi, brouillon) | C pour un enseignant (cas exceptionnel, tracé) | - | - | - | - |
| Soumettre | C (soi) | C (soi) | - | - | - | - | - |
| Lire l'impact calculé | L (soi) | L (soi) | L | L | L | - | L |
| Instruire (accepter, refuser, accepter en partie, transmettre) | - | - | V | V (au-delà du seuil) | - | - | - |
| Voir les contraintes des autres | - | - | L | L | L (matières) | - | L |
| Paramétrer seuils et circuit | - | - | L | M, V | - | - | L |
| Historique et trace | L (soi) | L (soi) | L | L | L (matières) | - | L |
| Importer des contraintes depuis un tableur | - | - | C | - | - | - | - |

Le responsable de l'emploi du temps ne décide jamais seul au-delà du seuil. Un enseignant ne voit pas les contraintes d'un autre enseignant (confidentialité), sauf ce que la décision publique impose (par exemple un jour sans cours accordé à tout un département).

## Écrans

1. Fenêtre de saisie (pilotage par le responsable EDT)
2. Mes contraintes (enseignant)
3. Saisie d'une contrainte
4. Récapitulatif avant soumission
5. File d'instruction (responsable EDT)
6. Détail d'une demande à instruire
7. Décision du chef de département
8. Suivi et trace d'une contrainte
9. Paramétrage du circuit et des seuils
10. Import de contraintes
11. Vue consolidée des contraintes acceptées

### 1. Fenêtre de saisie

- **But** : encadrer dans le temps la période où les enseignants saisissent.
- **Contenu** : période (début, fin), périmètre (département, semestre), enseignants concernés, état (Planifiée, Ouverte, Fermée), taux de participation (enseignants ayant soumis ou déclaré « sans contrainte »), liste des enseignants sans réponse.
- **Actions** : créer, ouvrir, fermer, prolonger (motif), relancer les non-répondants.
- **États** : aucune fenêtre (« Aucune fenêtre de saisie ouverte. »), fenêtre fermée pour l'enseignant (message avec la date de réouverture ou le moyen de demander une dérogation).

### 2. Mes contraintes

- **But** : voir et suivre toutes ses contraintes.
- **Contenu** : tableau : type, période concernée, résumé, état (Brouillon, Soumise, En instruction, Acceptée comme dure, Acceptée comme préférence pondérée, Acceptée en partie, Refusée, Expirée), date de la dernière décision, motif de la décision. Bouton « Je n'ai aucune contrainte » pour clore sa réponse. Récapitulatif d'impact total (heures de créneaux retirées).
- **Actions** : créer ; ouvrir ; modifier un brouillon ; retirer une soumise (avant instruction) ; contester une décision (nouveau cycle avec justification) ; dupliquer depuis l'année précédente.
- **États** : vide (« Vous n'avez saisi aucune contrainte. » ), chargement, erreur ; fenêtre fermée (lecture seule).

### 3. Saisie d'une contrainte

- **But** : exprimer une contrainte sans ambiguïté.
- **Contenu** : formulaire en étapes : (1) type (Indisponibilité imposée par un autre emploi, Préférence, Jour sans cours, Plafond, Regroupement), (2) quand : plages récurrentes et exceptions (modèle semaine, avec dates absolues de début et de fin), (3) portée : toutes mes matières ou certaines, (4) motif obligatoire et pièces facultatives, (5) calcul d'impact affiché en direct.
- **Impact affiché** : nombre d'heures de créneaux retirées, pourcentage de ses créneaux possibles, matières touchées, risque d'infaisabilité (Faible, Moyen, Élevé, avec explication), dépassement du seuil du département.
- **Actions** : enregistrer en brouillon ; soumettre ; ajouter une pièce ; annuler.
- **États** : motif manquant (erreur), plage invalide (fin avant début), contrainte déjà couverte par une autre (avertissement de doublon), dépassement de seuil (message : « Cette demande sera instruite par le chef de département »).

### 4. Récapitulatif avant soumission

- **Contenu** : toutes les contraintes en brouillon avec impact cumulé, seuil du département, chemin de validation prévu, délai de réponse annoncé.
- **Actions** : soumettre toutes ; retourner modifier.
- **États** : cumul au-dessus du seuil (message qui explique que l'ensemble sera décidé par le chef de département).

### 5. File d'instruction

- **But** : le responsable EDT traite les demandes.
- **Contenu** : tableau : enseignant, type, période, impact (heures, matières), risque d'infaisabilité, ancienneté, état, au-dessus du seuil (oui ou non). Tris par ancienneté, impact, enseignant. Filtres par état, type, matière.
- **Actions** : ouvrir ; décider en série pour les demandes de faible impact (acceptation groupée avec confirmation) ; transmettre au chef ; relancer.
- **États** : vide (« Aucune demande à instruire. »), demandes en retard de délai (texte « En retard de 2 jours »).

### 6. Détail d'une demande à instruire

- **Contenu** : contenu de la demande, motif, pièces, impact calculé, contraintes déjà acceptées du même enseignant, effet cumulé sur la faisabilité (simulation rapide avec le solveur sur le périmètre), historique de la demande, avis de la personne (échange).
- **Actions** : Accepter comme contrainte dure ; Accepter comme préférence pondérée (poids au choix parmi un barème) ; Accepter en partie (modifier la plage, réduire la portée) ; Refuser ; Transmettre au chef de département ; Demander des précisions (échange). Un motif est obligatoire pour toute décision autre qu'une acceptation sans modification.
- **États** : simulation en cours (chargement), simulation impossible (message), conflit avec une contrainte instruite plus tôt (affiché avec lien).

### 7. Décision du chef de département

- **Contenu** : demandes transmises ou au-dessus du seuil, avec l'avis du responsable EDT, l'impact, l'historique de décisions similaires.
- **Actions** : décider comme ci-dessus ; renvoyer avec instruction ; différer avec échéance.
- **États** : vide, délai proche (rappel).

### 8. Suivi et trace

- **Contenu** : chronologie : saisie, soumission, simulation, instruction, décision, notification, avec auteur et date. Consultable par l'enseignant concerné et les valideurs. Décision et motif toujours visibles.
- **Actions** : exporter (PDF ou CSV) ; contester.

### 9. Paramétrage du circuit

- **Contenu** : circuit choisi (responsable seul, ou responsable puis chef au-delà d'un seuil), seuils (heures retirées par enseignant, pourcentage de créneaux, jours entiers sans cours, nombre de demandes), délais de réponse, barème de pondération des préférences, types de contraintes autorisés, durée de validité (année, semestre, ponctuelle).
- **Actions** : modifier ; enregistrer ; historique des paramètres (versionnés).
- **États** : paramétrage incohérent (seuil du chef inférieur à celui du responsable : erreur).

### 10. Import de contraintes

- **Contenu** : dépôt d'un tableur (migration depuis l'ancien process) avec correspondance de colonnes, aperçu, rapport. Les contraintes importées passent à l'état « Soumise » et suivent le circuit.
- **Actions** : importer, corriger, annuler.

### 11. Vue consolidée

- **Contenu** : toutes les contraintes acceptées (dures et pondérées) avec leur auteur de décision, regroupées par enseignant, jour, matière ; charge d'équité (créneaux défavorables).
- **Actions** : exporter ; verrouiller le jeu de contraintes avant génération.
- **États** : jeu verrouillé (lecture seule), contraintes modifiées après verrouillage (liste).

## Champs

### Contrainte

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Enseignant | référence | O | Rempli par le système. |
| Département | référence | O | L'enseignant peut avoir des contraintes dans plusieurs départements. |
| Type | énumération | O | Indisponibilité, Préférence, Jour sans cours, Plafond, Regroupement. |
| Plages | liste de (jour de semaine ou date, heure de début, heure de fin) | O | Heures dans la grille du département, fin > début. |
| Période de validité | (début, fin) | O | Dans l'année, début ≥ début de semestre. |
| Portée | liste de matières ou « toutes » | O | Matières où l'enseignant intervient. |
| Plafond | entier et unité (heures par jour, jours par semaine, séances d'affilée) | O si type = Plafond | > 0. |
| Regroupement | énumération | O si type = Regroupement | Journées regroupées, semaines regroupées, blocs de 3 h. |
| Motif | texte | O | 10 à 1 000 caractères. Un motif générique (« personnel ») est signalé mais accepté. |
| Pièces | liste de fichiers | N | PDF, JPEG, 5 Mo chacune. Obligatoire si le type « Indisponibilité » repose sur un autre emploi et que le département l'exige. |
| Statut | énumération | O | Voir écran 2. |
| Poids | énumération | O si Acceptée comme préférence | Faible, Moyen, Fort. |
| Impact (heures retirées) | décimal | O (calculé) | |
| Risque d'infaisabilité | énumération | O (calculé) | Faible, Moyen, Élevé. |
| Au-dessus du seuil | booléen | O (calculé) | |
| Auteur de la décision | référence | O si décidée | |
| Motif de la décision | texte | O si décidée autre qu'acceptation simple | |
| Date limite d'instruction | date | O | Calculée par le délai du département. |

### Fenêtre de saisie

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Périmètre | référence | O | |
| Début, fin | date-heure | O | Fin postérieure au début. |
| Enseignants concernés | liste | O | Défaut : tous les intervenants du périmètre. |
| Message | texte long | N | |

### Paramètres du circuit

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Circuit | énumération | O | Responsable seul, Responsable puis chef. |
| Seuil d'heures retirées | décimal | O si circuit à deux niveaux | > 0. |
| Seuil de pourcentage de créneaux | décimal | N | 0 à 100. |
| Seuil de jours entiers | entier | N | ≥ 1. |
| Délai de réponse du responsable | entier (jours ouvrés) | O | ≥ 1. |
| Délai de réponse du chef | entier (jours ouvrés) | O si deux niveaux | ≥ 1. |

## Parcours principaux

1. **Ouvrir la campagne** : le responsable EDT crée la fenêtre de saisie, les enseignants sont notifiés.
2. **Déclarer une contrainte** : l'enseignant crée une indisponibilité (mardi après-midi du 2 au 30 mars, motif : autre emploi), voit l'impact en direct, enregistre en brouillon.
3. **Soumettre** : récapitulatif, soumission, notification au responsable EDT, annonce du délai.
4. **Instruire une demande simple** : le responsable ouvre la demande, simulation sans alerte, accepte comme dure ; l'enseignant est notifié avec la décision.
5. **Instruire en partie** : demande de « aucun cours le mercredi » : le responsable propose « mercredi matin seulement », motive, accepte en partie ; l'enseignant voit la décision, peut accepter ou contester.
6. **Transmettre au chef** : demande au-dessus du seuil : le responsable ajoute son avis, transmet ; le chef décide ; décision notifiée à l'enseignant et au responsable.
7. **Contester** : l'enseignant ouvre la décision refusée, ajoute des éléments, la demande repart au circuit avec mention « contestation ».
8. **Clore la campagne** : à l'échéance, le responsable EDT consulte la vue consolidée, relance les non-répondants, verrouille le jeu de contraintes ; plus aucune modification sans réouverture motivée.
9. **Modifier une contrainte après publication** : l'enseignant soumet une nouvelle contrainte pour la période restante, suit le même circuit, l'acceptation déclenche une replanification (06).
10. **Importer depuis un tableur** (transition) : le responsable charge le fichier, valide la correspondance, les contraintes passent en soumises.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Fenêtre ouverte | Enseignants concernés | Ouverture | Oui |
| Rappel de fin de fenêtre | Enseignants sans réponse | J-7, J-2 | Oui |
| Contrainte soumise | Responsable EDT | Soumission | Non |
| Décision | Enseignant | Décision | Oui |
| Demande transmise au chef | Chef | Transmission | Oui |
| Question du valideur | Enseignant | Demande de précisions | Oui |
| Demande en retard | Responsable EDT, chef | Délai dépassé | Oui |
| Contrainte expirée | Enseignant | Date de fin | Non |
| Jeu verrouillé | Enseignants concernés | Verrouillage | Oui |
| Replanification déclenchée par une contrainte | Concernés | Publication | Oui |

Aucune notification ne contient le motif de la contrainte d'un autre enseignant.

## Liens avec les autres modules

- **04 Prévisionnel** : l'impact se calcule sur les volumes et les séances à placer ; les souhaits de placement de matière suivent un circuit proche.
- **06 Emploi du temps** : seules les contraintes acceptées entrent dans la génération ; le rapport de vérification cite chaque contrainte acceptée ; une acceptation tardive déclenche une replanification minimale ; l'explication d'un échec nomme les contraintes en conflit.
- **01 Référentiel** : calendrier, personnes, départements ; enseignants multi-départements : une contrainte vaut pour un département précis ou pour tous, au choix, avec instruction dans chaque département concerné.
- **07 Salles** : une contrainte d'enseignant peut viser un site (éviter un campus) via les temps de trajet.
- **00 Socle** : journal d'audit de chaque décision.

## Règles d'accessibilité spécifiques

- La saisie des plages est possible sans calendrier visuel : sélecteurs jour, heure de début, heure de fin, au clavier. La grille de semaine est une aide facultative, avec rôle de grille et alternative en liste.
- L'impact est annoncé textuellement à chaque modification (région `aria-live="polite"`), sans reposer sur un graphique.
- Les états des contraintes sont des libellés complets, avec forme distincte.
- Le formulaire en étapes annonce « Étape 2 sur 5 » ; les erreurs sont listées en haut et liées aux champs.
- Les tableaux d'instruction ont des actions groupées accessibles au clavier et des cases nommées.
- Les décisions et motifs sont présents dans les courriels en texte, non seulement en pièce jointe.

## Cas limites

- Enseignant qui soumet deux contraintes qui se contredisent : détection à la soumission, correction proposée.
- Contrainte déjà couverte par un événement fixe ou des vacances : avertissement, aucune action nécessaire.
- Demande hors fenêtre : refusée par défaut, dérogation possible par le responsable EDT avec motif journalisé.
- Enseignant sans réponse à la clôture : état « Aucune contrainte déclarée », contraintes de l'année précédente non reprises automatiquement ; proposition de duplication à confirmer.
- Responsable EDT absent : délégation temporaire à un autre responsable avec trace.
- Le responsable EDT est lui-même enseignant concerné : sa demande est instruite par le chef de département.
- Demande qui rend le calcul infaisable : l'acceptation est bloquée si le solveur prouve l'infaisabilité (message avec contraintes en conflit), sauf décision explicite du chef avec liste de ce qui sera assoupli.
- Contrainte acceptée comme préférence puis non tenue par le planning : mention dans le rapport de qualité avec pondération.
- Enseignant multi-départements : l'impact est calculé sur le cumul de ses créneaux dans tous les départements ; chaque chef décide pour sa part.
- Décision contestée trois fois : l'escalade vers le chef est automatique à la deuxième contestation.
- Suppression d'un compte enseignant : contraintes archivées, jamais supprimées, sans motif visible aux tiers.

## Critères d'acceptation

- **CON-CA-01** : Étant donné une contrainte soumise et non décidée, quand le responsable EDT lance une génération, alors cette contrainte n'est pas prise en compte et le rapport de vérification la liste comme « non décidée ».
- **CON-CA-02** : Étant donné une décision « Refusée », quand le responsable enregistre sans motif, alors l'enregistrement est refusé et le champ motif est signalé en erreur.
- **CON-CA-03** : Étant donné une demande dont l'impact dépasse le seuil, quand le responsable EDT l'ouvre, alors les boutons « Accepter » et « Refuser » sont remplacés par « Transmettre au chef » et une phrase explique la règle.
- **CON-CA-04** : Étant donné une contrainte acceptée en partie, quand l'enseignant ouvre sa liste, alors il voit la demande initiale, la décision, la portée retenue et le motif.
- **CON-CA-05** : Étant donné une contrainte en saisie, quand l'enseignant modifie une plage, alors l'impact affiché (heures, matières, risque) est mis à jour en moins de 2 secondes et annoncé aux lecteurs d'écran.
- **CON-CA-06** : Étant donné une fenêtre de saisie fermée, quand un enseignant essaie de créer une contrainte, alors le formulaire est indisponible et indique comment demander une dérogation.
- **CON-CA-07** : Étant donné deux enseignants du même département, quand l'un ouvre la liste des contraintes, alors il ne voit que les siennes.
- **CON-CA-08** : Étant donné un enseignant rattaché à deux départements, quand il soumet une contrainte valable pour les deux, alors elle apparaît dans les deux files d'instruction et chaque chef décide pour son département.
- **CON-CA-09** : Étant donné une acceptation tardive après publication de l'emploi du temps, quand elle est enregistrée, alors une demande de replanification est créée pour le responsable EDT avec la liste des séances impactées.
- **CON-CA-10** : Étant donné un jeu de contraintes verrouillé, quand un enseignant soumet une nouvelle contrainte, alors elle est mise en file « après verrouillage » et n'entre pas dans la génération en cours.
- **CON-CA-11** : Étant donné une demande en retard de plus de son délai, quand la date est dépassée, alors le responsable et le chef reçoivent une notification et la ligne affiche « En retard de N jours ».
- **CON-CA-12** : Étant donné une contrainte, quand on consulte sa trace, alors chaque étape (saisie, soumission, décision) porte auteur, date-heure absolue et motif.
- **CON-CA-13** : Étant donné une acceptation qui rend la génération infaisable selon la simulation, quand le responsable valide, alors l'action est bloquée avec la liste des contraintes en conflit et l'option « Transmettre au chef ».
- **CON-CA-14** : Étant donné la saisie au clavier seul, quand l'enseignant remplit un type, des plages et un motif, alors il peut soumettre sans utiliser la souris.

## Points ouverts

- **[Ouvert]** Seuils par défaut au-delà desquels le chef de département décide (heures retirées, pourcentage, jours entiers).
- **[Ouvert]** Barème de pondération des préférences et nombre de niveaux.
- **[Ouvert]** Visibilité des motifs : les valideurs seuls, ou aussi le département en cas d'arbitrage collectif.
- **[Ouvert]** Délais de réponse par défaut (en jours ouvrés).
