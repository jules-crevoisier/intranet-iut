# 02 - Matériel

## Objectif

Permettre aux étudiants d'emprunter du matériel (audiovisuel, casques de réalité virtuelle, tablettes graphiques, etc.) en 3 actions et moins d'une minute sur mobile, et au gestionnaire de valider, remettre, suivre les retours et tenir l'inventaire.

**Décision de cadrage** : le matériel est toujours emprunté par les étudiants, même pour un cours. L'enseignant ne réserve pas : il **déclare un besoin de cours** (liste du matériel à faire emprunter par les étudiants pour une séance). Ce besoin apparaît à l'étudiant sur la séance et dans le cours du jour, avec un bouton « Emprunter ». L'enseignant voit l'état d'emprunt de sa promotion (qui a réservé, qui manque) sans emprunter lui-même.

Le matériel est disponible pour tous les enseignants (déclaration de besoin) et pour tous les étudiants des départements autorisés (les ressources sont partageables entre départements).

## Rôles et droits

| Fonction | Étudiant | Enseignant | Resp. formation | Chef dép. | Gestionnaire | Secrétariat | Direction IUT |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Catalogue | L | L | L | L | L, C, M, S | L | L |
| Disponibilités | L | L | L | L | L | L | L |
| Emprunter (demande) | C, M, S (soi) | - | - | - | C pour un étudiant | - | - |
| Mes emprunts | L (soi) | - | - | - | L (tous) | - | - |
| Déclarer un besoin de cours | - | C, M, S (soi) | C, M (Dép.) | - | - | - | - |
| Suivi des emprunts de ma promotion | - | L (ses groupes) | L (Dép.) | L (Dép.) | L | - | L |
| Valider, refuser, remettre, réceptionner | - | - | - | - | V | - | - |
| Inventaire, états, pannes | - | déclarer une panne | - | L | C, M, S | - | L |
| Règles et pénalités | - | - | - | L, M, V | L, M | - | L |
| Partage entre départements | - | - | - | V (son dép.) | M | - | V |

## Écrans

1. Catalogue
2. Fiche matériel
3. Planning de disponibilité
4. Assistant d'emprunt (3 actions)
5. Mes emprunts
6. Détail d'un emprunt
7. Déclarer un besoin de cours (enseignant)
8. Suivi des emprunts d'une séance ou d'une promotion (enseignant)
9. File du gestionnaire
10. Remise et retour (gestionnaire)
11. Inventaire
12. Fiche d'exemplaire et pannes
13. Règles, pénalités et fermetures
14. Statistiques et retards

### 1. Catalogue

- **But** : trouver du matériel par catégorie, besoin ou nom.
- **Contenu** : liste de familles (Audiovisuel, Réalité virtuelle, Tablettes graphiques, Éclairage, Son…) avec pour chacune : intitulé complet, nombre disponible aujourd'hui, durée maximale de prêt, délai minimum de demande. Filtres : catégorie, département, disponible à une date donnée. Recherche textuelle.
- **Actions** : ouvrir la fiche ; emprunter (ouvre l'assistant) ; exporter le catalogue (gestionnaire).
- **États** : vide (« Aucun matériel disponible pour votre département. »), chargement, erreur, famille indisponible (texte « Indisponible du … au … »).

### 2. Fiche matériel

- **Contenu** : nom explicite avec caractéristiques distinctives (jamais « Objectif A » : « Objectif 24-70 mm f/2,8, monture plein format »), photo avec texte alternatif, description, accessoires inclus, règles de prêt (durée max, délai, caution éventuelle), lieu de retrait, tutoriels liés du module cours (03), état général, nombre d'exemplaires et leur disponibilité.
- **Actions** : emprunter ; ajouter à un kit ; signaler un problème ; s'abonner à la disponibilité (liste d'attente).
- **États** : exemplaires tous empruntés (proposition « Prévenez-moi au retour »), matériel archivé.

### 3. Planning de disponibilité

- **But** : voir quand un matériel est libre.
- **Contenu** : semaine en vue grille (jours en colonnes, familles en lignes) avec alternative liste par jour. Chaque cellule indique en texte : Libre, Réservé, En attente de validation, Fermé, Vacances, Indisponible (panne). Pictogramme et libellé, jamais la couleur seule.
- **Actions** : choisir une période ; sélectionner un créneau pour démarrer l'emprunt ; changer de semaine au clavier ; s'abonner au flux ICS de ses emprunts.
- **États** : chargement par squelette, semaine entièrement fermée (« Fermé du … au … : vacances »), erreur.

### 4. Assistant d'emprunt (3 actions)

- **But** : emprunter en trois actions maximum.
- **Les 3 actions** : (1) choisir le matériel et le créneau sur une seule page (le matériel d'un besoin de cours est pré-sélectionné ; le créneau proposé est celui qui précède la séance) ; (2) renseigner le projet (menu : cours, SAÉ, projet personnel, association ; ligne de motif facultative) ; (3) confirmer en vérifiant le récapitulatif.
- **Contenu** : le récapitulatif nomme le matériel, les dates absolues de retrait et de retour, le lieu de retrait, la règle applicable, les accessoires inclus. Les règles (un boîtier, un objectif, un trépied par créneau) sont appliquées par kit prédéfini plutôt que par erreurs après coup.
- **Actions** : confirmer ; modifier ; ajouter un kit prédéfini ; annuler.
- **États** : conflit de créneau (le matériel vient d'être pris : proposition des deux créneaux libres les plus proches), règle violée (« Le délai minimum est de 24 h : le premier créneau possible est jeudi 14 janvier à 9 h »), étudiant bloqué (retard non résolu : message avec lien vers l'emprunt en retard), succès (écran de confirmation avec QR code de retrait, bouton « Ajouter à mon agenda »).

### 5. Mes emprunts

- **Contenu** : onglets En cours (avec échéances et statut texte), À venir, Historique. Le compteur d'accueil affiche exactement le même nombre que l'onglet (une seule source). Chaque ligne : matériel, dates, état.
- **Actions** : ouvrir ; prolonger (si règle le permet) ; annuler avant retrait ; afficher le QR code ; s'abonner à l'ICS.
- **États** : vide (« Vous n'avez aucun emprunt en cours. » + lien vers le catalogue), chargement, erreur.

### 6. Détail d'un emprunt

- **Contenu** : matériel et exemplaire attribué, fenêtre de retrait et de retour, état (Demandé, Validé, Prêt à retirer, Remis, En retard, Rendu, Rendu avec réserves, Annulé, Refusé), historique daté des changements, séance liée s'il y en a une, accessoires attendus, QR code, motif de refus.
- **Actions** : prolonger, annuler, signaler un problème, contacter le gestionnaire.
- **États** : erreur, refus avec motif.

### 7. Déclarer un besoin de cours

- **But** : l'enseignant indique ce que les étudiants doivent emprunter pour une séance.
- **Contenu** : depuis la séance (06) ou la fiche de cours (03) : choix de la séance, du matériel et de la quantité par groupe ou par étudiant, de la date limite d'emprunt, consigne. Contrôle de faisabilité en direct (« Stock suffisant pour 30 étudiants : non, 22 disponibles sur le créneau »).
- **Actions** : enregistrer ; modifier ; retirer ; demander au gestionnaire un renfort de stock.
- **États** : stock insuffisant (avertissement non bloquant, notification au gestionnaire), séance supprimée (besoin orphelin signalé), chargement, erreur.

### 8. Suivi de ma promotion

- **Contenu** : tableau pour une séance : étudiants du groupe, état d'emprunt (Pas encore emprunté, Demandé, Validé, Remis, Rendu), relance possible. Compteur global.
- **Actions** : relancer en un clic les étudiants sans emprunt (notification) ; exporter la liste.
- **États** : besoin non déclaré, aucun étudiant concerné.

### 9. File du gestionnaire

- **But** : traiter ce qui attend.
- **Contenu** : onglets À valider, À remettre aujourd'hui, Retours attendus, En retard, Pannes. Tri par échéance. Actions de masse.
- **Actions** : valider, refuser (motif obligatoire), proposer un autre créneau ou un autre matériel, remettre, relancer.
- **États** : vide (« Rien à traiter »), chargement, erreur, conflit détecté (deux demandes pour le dernier exemplaire : arbitrage affiché).

### 10. Remise et retour

- **But** : opération au comptoir, rapide, utilisable sur mobile et par lecture de QR code.
- **Contenu** : identification de l'emprunt (scan ou recherche), liste de contrôle des accessoires, état avant et après, photo facultative, commentaire.
- **Actions** : remettre, réceptionner, réceptionner avec réserves (génère une fiche panne), refuser un retour incomplet.
- **États** : emprunt introuvable, accessoire manquant (retour partiel), déjà rendu.

### 11. Inventaire

- **Contenu** : tableau des familles et exemplaires : référence interne, numéro de série, état, localisation, date d'achat, département propriétaire, partage. Import et export CSV.
- **Actions** : créer, modifier, archiver (jamais supprimer un exemplaire ayant un historique), déplacer, marquer en panne, envoyer en maintenance, imprimer étiquettes avec QR.
- **États** : vide (invite à importer), erreur d'import.

### 12. Pannes

- **Contenu** : liste des déclarations (exemplaire, déclarant, description, gravité, état : Déclarée, Prise en charge, Réparée, Réformée). Un exemplaire en panne est retiré des disponibilités et les emprunts impactés sont listés.
- **Actions** : déclarer, prendre en charge, clore, replanifier les emprunts impactés (propose des remplaçants).
- **États** : aucun.

### 13. Règles, pénalités et fermetures

- **Contenu** : règles par famille (durée maximale, délai minimum, quantité par créneau, créneaux types), fermetures (vacances, inventaire), barème de pénalités (suspension de droit d'emprunt, délai), liste noire (suspensions en cours).
- **Actions** : modifier (gestionnaire), valider un changement de règle (chef de département), lever une suspension avec motif.
- **États** : règle incohérente (durée max inférieure à la durée du créneau minimal : erreur).

### 14. Statistiques

- **Contenu** : taux d'utilisation par famille, retards, pannes, demandes refusées, délai moyen de validation. Tableaux et graphiques avec alternative en tableau.
- **Actions** : filtrer par période ; exporter.

## Champs

### Famille de matériel

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Intitulé | texte | O | 3 à 120 caractères, unique par organisation. |
| Catégorie | énumération configurable | O | |
| Description | texte long | O | Texte lisible, caractéristiques clés. |
| Photo | fichier | N | JPEG, PNG, 2 Mo ; texte alternatif obligatoire si photo. |
| Durée maximale de prêt | durée | O | 1 h à 30 jours. |
| Délai minimum de demande | durée | O | 0 à 14 jours. Défaut paramétrable. |
| Mode de créneau | énumération | O | Demi-journée, Horaires fixes, Libre. |
| Lieu de retrait | référence (salle) | O | |
| Caution | décimal | N | ≥ 0. |
| Accessoires inclus | liste | N | |
| Départements autorisés | liste de références | O | Au moins un. |
| Validation requise | booléen | O | Défaut : oui. Si non, confirmation automatique. |
| Tutoriels liés | liste de références vers le module cours | N | |

### Exemplaire

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Référence interne | texte | O | Unique. |
| Famille | référence | O | |
| Numéro de série | texte | N | |
| État | énumération | O | En service, En panne, En maintenance, Réformé, Perdu. |
| Localisation | référence | O | |
| Date d'achat | date | N | Passée. |
| Département propriétaire | référence | O | |

### Emprunt

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Emprunteur | référence | O | Étudiant uniquement. |
| Famille et exemplaire | références | O | L'exemplaire est attribué à la validation. |
| Début, fin | date-heure | O | Respectent mode de créneau, délai, durée max et fermetures. |
| Projet | énumération | O | Cours, SAÉ, Projet personnel, Association. |
| Motif | texte | N | 500 caractères. Obligatoire si projet = Association. |
| Séance liée | référence | N | Remplie si issu d'un besoin de cours. |
| État | énumération | O | Voir détail d'un emprunt. |
| Motif de refus | texte | O si Refusé | |
| Contrôle à la remise, au retour | liste de cases et commentaire | O au passage | |

### Besoin de cours

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Séance | référence | O | Séance future. |
| Famille | référence | O | |
| Quantité par étudiant ou par groupe | entier | O | ≥ 1. |
| Date limite d'emprunt | date-heure | O | Avant la séance, au moins le délai minimum de la famille. |
| Consigne | texte long | N | |

## Parcours principaux

1. **Emprunter pour un cours** : l'étudiant ouvre sa séance dans « ma journée », voit « Matériel à emprunter pour ce cours », choisit « Emprunter », les 3 actions s'enchaînent avec matériel et créneau pré-sélectionnés, il confirme, reçoit le QR code et l'ajout à l'agenda.
2. **Emprunter pour un projet personnel** : depuis le catalogue, fiche, « Emprunter », créneau, projet, confirmation.
3. **Déclarer un besoin de cours** : l'enseignant ouvre la séance, « Déclarer un besoin de matériel », choisit les familles et quantités, enregistre. Les étudiants du groupe sont notifiés ; le gestionnaire est averti si le stock ne suffit pas.
4. **Valider une demande** : le gestionnaire ouvre la file, examine, valide, un exemplaire est attribué, l'étudiant est notifié.
5. **Remettre et recevoir** : au comptoir, scan du QR code, liste de contrôle, remise ; au retour, contrôle, réception, ou réception avec réserves qui crée une fiche panne.
6. **Gérer un retard** : à l'échéance, rappel automatique ; à J+1, état « En retard » et notification du gestionnaire ; à J+3, pénalité selon barème.
7. **Replanifier après panne** : une panne déclarée sur un exemplaire déjà attribué liste les emprunts impactés, propose un exemplaire de remplacement, notifie les étudiants.
8. **Suivre sa promotion** : l'enseignant ouvre le suivi de sa séance et relance les étudiants sans emprunt.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Demande reçue | Gestionnaire | Création | Non |
| Demande validée, refusée, modifiée | Étudiant | Décision | Oui |
| Rappel de retrait | Étudiant | J-1 et 2 h avant | Non |
| Rappel de retour | Étudiant | J-1 et 2 h avant | Oui |
| Retard | Étudiant, gestionnaire | Échéance dépassée | Oui |
| Pénalité appliquée | Étudiant | Application | Oui |
| Besoin de cours déclaré ou modifié | Étudiants du groupe | Action enseignant | Oui |
| Stock insuffisant | Gestionnaire, enseignant | Déclaration d'un besoin | Non |
| Panne sur un emprunt prévu | Étudiant, gestionnaire | Déclaration de panne | Oui |
| Matériel de nouveau disponible | Abonné | Retour | Non |

## Liens avec les autres modules

- **06 Emploi du temps** : la séance affiche « matériel à emprunter » ; le créneau d'emprunt proposé précède la séance ; une séance annulée annule ou signale les emprunts liés.
- **03 Cours** : un cours cite le matériel, avec bouton de réservation ; les tutoriels sont liés à la fiche matériel.
- **07 Salles** : le lieu de retrait est une salle ; le matériel fixe d'une salle est géré par 07, le matériel prêtable par 02.
- **01 Référentiel** : calendrier (fermetures, vacances), personnes, départements.
- **08 Scolarité** : un emprunt non rendu peut bloquer la remise d'un document officiel selon règle de l'établissement **[Ouvert]**.
- **09 Administration** : import de l'inventaire et de l'historique depuis Matos MMI.

## Règles d'accessibilité spécifiques

- La grille de disponibilité a des rôles de tableau ou de grille corrects, une alternative en liste par jour, une navigation par flèches, un nom complet par cellule (« Caméra, mercredi 13 janvier, Réservé »).
- Les états (Libre, Réservé, En attente, Fermé, Vacances) ont chacun un libellé texte et une forme distincte.
- L'assistant d'emprunt conserve ses choix en cas d'erreur, annonce l'étape courante (« Étape 2 sur 3 »).
- Le QR code est doublé d'un code alphanumérique saisissable.
- Chaque exemplaire et famille a un nom distinct (aucun « A à H »). Les équipements identiques sont distinguables par leur référence interne affichée.
- Les actions de masse du gestionnaire sont utilisables au clavier, les cases de sélection portent le nom de l'emprunt.

## Cas limites

- Deux étudiants demandent le dernier exemplaire en même temps : le premier enregistré l'emporte, le second reçoit les deux créneaux libres les plus proches.
- Un étudiant quitte la formation avec du matériel en cours : emprunt signalé au gestionnaire, blocage de sortie du dossier selon paramétrage.
- Un étudiant demande après la limite de délai pour une séance du lendemain : le système refuse avec la première date possible et propose de demander une dérogation au gestionnaire (motif obligatoire).
- Séance déplacée : le créneau d'emprunt est proposé au nouvel horaire, l'étudiant est notifié, les emprunts validés ne sont pas annulés automatiquement.
- Fermeture exceptionnelle pendant un emprunt : prolongation automatique à la réouverture, notification.
- Perte ou vol : déclaration, état « Perdu », procédure de remboursement selon établissement.
- Matériel partagé entre départements : règle de priorité configurable (département propriétaire d'abord), arbitrage visible.
- Besoin de cours pour 150 étudiants avec 20 exemplaires : possible, le système propose un tour de rôle par groupe.
- Retour à une heure où le comptoir est fermé : boîte de retour déclarable avec contrôle différé.

## Critères d'acceptation

- **MAT-CA-01** : Étant donné un étudiant sur sa séance avec besoin de matériel, quand il choisit « Emprunter », alors la réservation est confirmée en 3 actions ou moins, matériel et créneau étant pré-sélectionnés.
- **MAT-CA-02** : Étant donné un enseignant, quand il tente de créer un emprunt à son nom, alors l'action n'existe pas et un message indique qu'il peut déclarer un besoin de cours.
- **MAT-CA-03** : Étant donné un besoin de cours enregistré, quand l'étudiant du groupe ouvre sa séance, alors il voit le matériel, la quantité, la date limite et le bouton « Emprunter ».
- **MAT-CA-04** : Étant donné une demande à moins de 24 h avec délai minimum 24 h, quand l'étudiant valide, alors la demande est refusée avec la première date possible indiquée.
- **MAT-CA-05** : Étant donné un exemplaire en panne, quand un étudiant consulte le planning, alors cet exemplaire n'est pas proposé et les emprunts qui lui étaient attribués sont signalés au gestionnaire.
- **MAT-CA-06** : Étant donné un compteur « Mes emprunts » sur l'accueil, quand l'étudiant ouvre « Mes emprunts », alors le nombre d'éléments listés égale le compteur.
- **MAT-CA-07** : Étant donné un emprunt dépassant son échéance, quand le lendemain commence, alors l'état affiche « En retard », le gestionnaire et l'étudiant sont notifiés.
- **MAT-CA-08** : Étant donné un étudiant avec un emprunt en retard, quand il tente d'en créer un nouveau, alors la demande est refusée avec un lien vers l'emprunt en retard.
- **MAT-CA-09** : Étant donné une grille de disponibilité, quand un lecteur d'écran la parcourt, alors chaque cellule annonce le matériel, la date et l'état en toutes lettres.
- **MAT-CA-10** : Étant donné une demande refusée, quand le gestionnaire valide le refus sans motif, alors l'action est bloquée et le champ motif est signalé en erreur.
- **MAT-CA-11** : Étant donné une séance annulée dans l'emploi du temps, quand l'annulation est publiée, alors les emprunts liés sont signalés à l'étudiant et au gestionnaire et le besoin de cours est marqué orphelin.
- **MAT-CA-12** : Étant donné un exemplaire ayant un historique, quand le gestionnaire tente de le supprimer, alors la suppression est refusée et l'archivage est proposé.
- **MAT-CA-13** : Étant donné un retour avec réserves, quand le gestionnaire le réceptionne, alors une fiche panne est créée et l'exemplaire est retiré des disponibilités.
- **MAT-CA-14** : Étant donné un département non autorisé sur une famille, quand un de ses étudiants consulte le catalogue, alors cette famille n'apparaît pas.
- **MAT-CA-15** : Étant donné un emprunt validé, quand l'étudiant s'abonne au flux ICS, alors l'événement apparaît dans son agenda avec dates absolues, lieu de retrait et lien vers le détail.
- **MAT-CA-16** : Étant donné un import de l'historique de Matos MMI, quand il est terminé, alors les emprunts passés sont consultables dans « Historique » sans doublon.

## Points ouverts

- **[Ouvert]** Vues enseignant et gestionnaire de Matos MMI non observées : la file du gestionnaire est conçue à partir du besoin métier, à confronter à un compte réel.
- **[Ouvert]** Caution et pénalités : montants, suspension en jours, procédure en cas de perte.
- **[Ouvert]** Blocage de documents officiels pour matériel non rendu.
- **[Ouvert]** Étudiants en alternance : règles de prêt pendant les semaines entreprise (suspendre ou autoriser).
