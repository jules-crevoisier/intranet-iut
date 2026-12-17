# 07 - Salles

## Objectif

Tenir le parc de salles partagé d'un IUT (capacités, types, équipements, accessibilité), gérer les réservations ponctuelles (par un enseignant ou une association), montrer les salles libres, et garantir l'absence de conflit avec l'emploi du temps. Les salles sont des ressources communes entre départements, avec règles de priorité et arbitrage.

## Rôles et droits

| Fonction | Étudiant | Association | Enseignant | Vacataire | Resp. EDT | Chef dép. | Gestionnaire salles | Direction IUT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Voir la liste des salles et équipements | L | L | L | L | L | L | L | L |
| Voir l'occupation (planning) | L (salles publiques) | L | L | L | L | L | L | L |
| Demander une réservation ponctuelle | C (via association) | C | C | C | C | C | C | C |
| Valider une réservation | - | - | - | - | V (salles de son dép.) | V (salles de son dép.) | V | V |
| Créer ou modifier une salle | - | - | - | - | - | M (salles de son dép.) | C, M, S | C, M |
| Définir les règles de priorité et de partage | - | - | - | - | - | V (son dép.) | M | V |
| Bloquer une salle (travaux, panne) | - | - | - | - | C | C | C | C |
| Arbitrer un conflit | - | - | - | - | V (dép.) | V | V | V (inter-départements) |
| Signaler un problème | C | C | C | C | C | C | C | C |

Une association étudiante est une entité du référentiel, avec un ou plusieurs responsables étudiants. Les étudiants ne réservent pas en leur nom propre, ils passent par leur association ou par un enseignant porteur.

## Écrans

1. Parc de salles
2. Fiche salle
3. Planning d'occupation
4. Salles libres (recherche)
5. Demande de réservation
6. Mes réservations
7. File de validation
8. Arbitrage de conflit
9. Règles de partage et de priorité
10. Blocages et indisponibilités
11. Capacités et équipements (administration)
12. Signalements et incidents

### 1. Parc de salles

- **Contenu** : tableau des salles : code et nom complets, site, bâtiment, étage, capacité, type, équipements, accessibilité, département propriétaire, partage (privée, partagée avec …, commune). Filtres par type, capacité minimale, équipement, site, accessibilité.
- **Actions** : ouvrir ; exporter ; créer (gestionnaire) ; importer.
- **États** : vide, chargement, erreur, résultat de filtre vide.

### 2. Fiche salle

- **Contenu** : photo avec texte alternatif, plan d'accès textuel (« Bâtiment B, 2e étage, au fond à gauche »), capacité (places assises, en configuration examen), type, équipements (vidéoprojecteur, postes informatiques, logiciels installés, studio, tableau), accessibilité PMR (accès, ascenseur, places adaptées), règles de réservation, contact du gestionnaire, planning de la semaine, documentation pratique liée (03), matériel prêtable sur place (02).
- **Actions** : réserver ; signaler un problème ; s'abonner à l'ICS de la salle ; bloquer (gestionnaire).
- **États** : salle fermée (motif et dates), salle archivée.

### 3. Planning d'occupation

- **Contenu** : vue jour et semaine, salles en lignes, créneaux en colonnes, avec alternative en liste. Chaque occupation indique son origine en texte : Cours (emploi du temps), Réservation validée, Réservation en attente, Examen, Bloquée, Travaux. Les occupations de cours sont en lecture seule ici (modifiées dans 06).
- **Actions** : sélectionner un créneau libre pour réserver ; filtrer ; imprimer ; exporter.
- **États** : chargement, aucun résultat, erreur.

### 4. Salles libres

- **But** : trouver une salle disponible maintenant ou plus tard.
- **Contenu** : formulaire (date, début, fin ou « maintenant », capacité, type, équipements, accessibilité) et résultats triés par adéquation (capacité la plus proche, proximité d'un site), chacun avec bouton « Réserver ».
- **Actions** : rechercher ; réserver ; mémoriser une recherche.
- **États** : aucune salle (suggestions : élargir la capacité, décaler d'une heure, autre site avec temps de trajet).

### 5. Demande de réservation

- **Contenu** : formulaire court : salle (ou critère), date, horaire, récurrence facultative (hebdomadaire jusqu'à une date), objet, effectif attendu, équipements, demandeur (personne ou association), responsable de l'événement, besoin de matériel (lié à 02), accord d'ouverture hors horaires.
- **Actions** : envoyer ; enregistrer en brouillon ; annuler.
- **États** : conflit avec un cours (« Cette salle est occupée par un cours le jeudi 14 janvier de 8 h à 10 h. Salles libres proches : 204, 206. »), conflit avec une autre demande (état « En attente »), hors horaires d'ouverture (erreur), capacité insuffisante (avertissement bloquant si règle stricte), préavis insuffisant.

### 6. Mes réservations

- **Contenu** : onglets À venir, En attente, Passées. Statut en texte : En attente, Validée, Refusée, Annulée, Terminée.
- **Actions** : modifier (si en attente), annuler (confirmation), dupliquer, exporter ICS.
- **États** : vide avec lien « Chercher une salle ».

### 7. File de validation

- **Contenu** : demandes à traiter, triées par échéance, avec indication du conflit éventuel, de la priorité du demandeur, de l'historique du demandeur (annulations tardives, dégradations).
- **Actions** : valider ; refuser (motif obligatoire) ; proposer une autre salle ; demander des précisions ; valider en série.
- **États** : vide, conflit ouvert (renvoi à l'arbitrage).

### 8. Arbitrage de conflit

- **Contenu** : deux demandes ou une demande et un cours en concurrence pour la salle, avec priorités selon les règles, impact, alternatives.
- **Actions** : donner priorité à l'une ; déplacer l'autre vers une salle proposée ; faire arbitrer par le chef ou la direction (inter-départements) ; notifier.
- **États** : décision prise (verrouillée avec trace).

### 9. Règles de partage et de priorité

- **Contenu** : par salle ou groupe de salles : propriétaire, départements autorisés, priorité (cours du département propriétaire, cours d'un autre département, examens, réservations ponctuelles, événements d'association), plages réservées aux cours, horaires d'ouverture, préavis minimum, durée maximale, récurrence autorisée, validation automatique ou manuelle.
- **Actions** : modifier ; versionner ; simuler l'effet d'une règle sur les réservations en attente.
- **États** : règle incohérente (par exemple priorité circulaire).

### 10. Blocages et indisponibilités

- **Contenu** : liste des blocages (travaux, panne, événement de l'établissement) avec période, motif, séances impactées.
- **Actions** : créer un blocage ; l'étendre ; le lever. À la création, les séances de cours impactées sont listées et envoyées au responsable EDT.
- **États** : blocage sans séance impactée, blocage avec séances (alerte).

### 11. Capacités et équipements

- **Contenu** : catalogue d'équipements (vidéoprojecteur, tableau numérique, postes de travail, logiciels, plateau de tournage, hotte, accès PMR), types de salles (amphi, salle de TD, salle informatique, studio, laboratoire), configurations (cours, examen, U).
- **Actions** : créer, modifier, archiver.

### 12. Signalements

- **Contenu** : liste des signalements (salle, objet, gravité, auteur, état Ouvert, Pris en charge, Résolu), avec photos facultatives.
- **Actions** : créer ; assigner ; résoudre ; bloquer la salle si grave.

## Champs

### Salle

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Code | texte | O | Unique par site, 1 à 12 caractères. |
| Nom | texte | O | |
| Site, bâtiment, étage | références | O | |
| Type | énumération | O | Amphi, TD, Informatique, Studio, Laboratoire, Salle de réunion, Autre. |
| Capacité (places) | entier | O | ≥ 1. |
| Capacité en configuration examen | entier | N | ≤ capacité. |
| Équipements | liste de références | N | |
| Accessibilité | énumération | O | Accessible, Partiellement accessible, Non accessible, avec précisions textuelles. |
| Département propriétaire | référence | O | |
| Départements autorisés | liste | O | |
| Partage | énumération | O | Privée, Partagée, Commune. |
| Réservable ponctuellement | booléen | O | |
| Horaires d'ouverture | liste de plages | O si réservable | |
| Gestionnaire | référence | O | |

### Réservation

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Salle | référence | O | |
| Demandeur | référence (personne ou association) | O | |
| Responsable de l'événement | référence | O | Enseignant ou personnel si demandeur est association. |
| Début, fin | date-heure | O | Dans les horaires d'ouverture, hors blocages, préavis respecté, durée ≤ maximum. |
| Récurrence | (fréquence, date de fin) | N | Fin ≤ fin d'année universitaire, jamais plus de 20 occurrences. |
| Objet | texte | O | 5 à 200 caractères. |
| Effectif attendu | entier | O | ≥ 1 ; ≤ capacité (règle). |
| Équipements demandés | liste | N | Disponibles dans la salle. |
| Statut | énumération | O | Brouillon, En attente, Validée, Refusée, Annulée, Terminée. |
| Motif de refus | texte | O si Refusée | |

### Règle de partage

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Salle ou groupe | référence | O | |
| Ordre de priorité | liste ordonnée | O | Sans doublon. |
| Plages réservées aux cours | liste de plages | N | |
| Préavis minimum | durée | O | 0 à 60 jours. |
| Durée maximale | durée | O | |
| Validation | énumération | O | Automatique, Manuelle, Manuelle au-delà d'un seuil d'effectif. |

### Blocage

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Salle | référence | O | |
| Début, fin | date-heure | O | |
| Motif | texte | O | |
| Séances impactées | liste (calculée) | O | |

## Parcours principaux

1. **Réserver pour un événement** : l'enseignant porteur ouvre « Salles libres », saisit date et capacité, choisit, remplit objet et effectif, envoie.
2. **Réserver pour une association** : un étudiant de l'association saisit la demande ; un enseignant ou personnel responsable est désigné et confirme.
3. **Valider** : le gestionnaire ouvre la file, voit conflits et priorités, valide ou propose une autre salle.
4. **Arbitrer** : deux départements demandent le même amphi ; l'arbitrage selon les règles, sinon décision de la direction.
5. **Bloquer une salle** : travaux déclarés, les séances impactées sont listées, le responsable EDT lance une replanification (06).
6. **Trouver une salle libre maintenant** : sur mobile, l'enseignant dont la salle est inutilisable cherche une salle libre à proximité et la réserve immédiatement (validation automatique sur salle commune).
7. **Libérer une salle** : un demandeur annule ; si des demandes en attente ont perdu contre cette réservation, elles sont ré-instruites.
8. **Voir l'occupation** : le gestionnaire exporte les taux d'occupation pour l'année.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Demande reçue | Gestionnaire | Création | Non |
| Réservation validée ou refusée | Demandeur, responsable | Décision | Oui |
| Réservation modifiée ou déplacée | Demandeur | Modification | Oui |
| Conflit détecté | Gestionnaire, concernés | Détection | Oui |
| Salle bloquée avec séances impactées | Responsable EDT, enseignants | Blocage | Oui |
| Rappel avant l'événement | Demandeur | J-1 | Non |
| Libération de créneau demandé | Demandeurs en attente | Annulation | Non |
| Incident signalé | Gestionnaire | Création | Oui |

## Liens avec les autres modules

- **06 Emploi du temps** : les salles sont des données du solveur ; les cours occupent les salles ; les blocages déclenchent la replanification ; les réservations ponctuelles sont vues comme indisponibilités lors de la génération suivante.
- **04 Prévisionnel** : besoins logistiques (type de salle, équipement) lus par le planning.
- **02 Matériel** : retrait en salle, matériel prêtable sur place, demande de matériel jointe à une réservation.
- **03 Cours** : documentation pratique d'une salle.
- **08 Scolarité** : salles pour les examens, aménagements (salle accessible, salle séparée pour tiers-temps).
- **01 Référentiel** : sites, bâtiments, temps de trajet, associations.

## Règles d'accessibilité spécifiques

- L'accessibilité de la salle (PMR, surdité, mobilité) est un filtre de premier niveau et une information obligatoire.
- Le planning en grille a l'alternative en liste avec les mêmes informations ; les créneaux libres et occupés se distinguent par texte et forme.
- Un résultat de recherche de salle indique en texte la distance et le temps de trajet depuis la salle d'origine.
- Les plans d'accès sont décrits en texte en plus d'un éventuel plan visuel.
- Les formulaires de réservation fonctionnent au clavier seul, avec sélecteurs de date accessibles (saisie directe possible).

## Cas limites

- Réservation récurrente avec une occurrence en conflit : seule cette occurrence est refusée, le reste est conservé après confirmation du demandeur.
- Cours inséré après une réservation validée : la réservation n'est pas supprimée, un conflit est ouvert et arbitré ; priorité par défaut aux cours.
- Salle partagée entre deux IUT de composantes différentes : règles par composante, arbitrage par la direction de l'établissement.
- Salle capable de deux configurations (cours, examen) : la capacité utilisée est celle de la configuration, l'examen impose la capacité examen.
- Étudiant demandant en son nom propre : refusé, orientation vers l'association ou un enseignant.
- Association dissoute ou sans responsable : réservations futures suspendues, notification.
- Salle sans gestionnaire : alerte au chef de département, validation par défaut au responsable EDT.
- Demande après fermeture d'un site (vacances) : refusée avec date de réouverture.
- Réservation pour examen d'un étudiant avec tiers-temps : la durée de réservation couvre la majoration, salle séparée possible.

## Critères d'acceptation

- **SAL-CA-01** : Étant donné une salle occupée par un cours le jeudi de 8 h à 10 h, quand un enseignant demande cette salle le jeudi à 9 h, alors la demande est refusée avec le nom du cours et des salles libres proches proposées.
- **SAL-CA-02** : Étant donné une réservation validée, quand le responsable EDT lance la génération suivante, alors la salle est vue comme indisponible sur ce créneau.
- **SAL-CA-03** : Étant donné un étudiant sans association, quand il tente de créer une réservation, alors l'action est refusée avec orientation vers un enseignant porteur.
- **SAL-CA-04** : Étant donné une salle bloquée pour travaux sur une semaine avec 6 séances de cours, quand le gestionnaire valide le blocage, alors la liste des 6 séances est transmise au responsable EDT avec notification aux enseignants.
- **SAL-CA-05** : Étant donné une salle de capacité 30, quand un enseignant demande pour 40 personnes, alors la demande est refusée avec la capacité citée, ou, si la règle l'autorise, passe en validation manuelle.
- **SAL-CA-06** : Étant donné une recherche de salles libres avec filtre « accessible PMR », quand les résultats s'affichent, alors seules les salles marquées Accessible apparaissent.
- **SAL-CA-07** : Étant donné deux demandes pour le même créneau, quand le gestionnaire ouvre l'arbitrage, alors les priorités selon les règles sont affichées et la décision enregistrée est tracée.
- **SAL-CA-08** : Étant donné une réservation récurrente de 10 occurrences dont une en conflit, quand elle est soumise, alors 9 sont acceptées après confirmation et 1 refusée avec motif.
- **SAL-CA-09** : Étant donné un planning d'occupation, quand un lecteur d'écran le parcourt en vue liste, alors chaque occupation annonce la salle, l'heure, l'origine et l'état.
- **SAL-CA-10** : Étant donné une salle commune à deux départements, quand le département non propriétaire réserve, alors les règles de partage et la priorité du propriétaire sont appliquées.
- **SAL-CA-11** : Étant donné une salle archivée, quand un enseignant la cherche, alors elle n'apparaît pas dans les salles libres mais reste visible dans l'historique des séances.
- **SAL-CA-12** : Étant donné une réservation annulée, quand des demandes en attente étaient en concurrence, alors elles sont ré-instruites et leurs demandeurs notifiés.

## Points ouverts

- **[Ouvert]** Règles de priorité par défaut entre départements (propriétaire d'abord ou premier arrivé).
- **[Ouvert]** Statut juridique des associations et règles de responsabilité en cas de dégradation.
- **[Ouvert]** Gestion des clés et badges d'accès, hors périmètre pour l'instant.
- **[Ouvert]** Intégration avec le planning des salles de l'université (ADE, Celcat) pour les salles hors IUT.
