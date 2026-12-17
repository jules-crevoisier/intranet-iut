# 06 - Emploi du temps

## Objectif

Générer, vérifier, relire, publier et faire vivre l'emploi du temps d'un ou plusieurs départements, avec des garanties démontrables : aucune règle dure violée dans un planning publié, brouillons rejouables, rapport de vérification indépendant du solveur, modifications en cours d'année notifiées. La séance est l'objet pivot de toute l'application : elle mène au cours du jour (03), au matériel à emprunter (02), à l'appel (08) et à l'évaluation associée (08).

Le responsable de l'emploi du temps est l'utilisateur principal du module. Le moteur de cal-iut (CP-SAT) est repris derrière une interface de planification propre ; les règles sont des données paramétrables par établissement et département, jamais du code.

## Rôles et droits

| Fonction | Étudiant | Enseignant | Vacataire | Resp. EDT | Resp. formation | Chef dép. | Gestionnaire salles | Secrétariat | Direction IUT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Voir l'emploi du temps publié (soi, groupe, enseignant, salle) | L (soi, ses groupes) | L (soi, tous) | L (soi) | L | L | L | L | L | L |
| Voir un brouillon | - | L (relecture ouverte) | - | L, M | L | L | L (salles) | - | L |
| Paramétrer règles, créneaux, poids | - | - | - | C, M | L | V | - | - | L |
| Lancer, annuler une génération | - | - | - | C, S | - | C | - | - | - |
| Comparer des brouillons | - | - | - | L | L | L | - | - | L |
| Modifier une séance d'un brouillon | - | - | - | M | - | - | - | - | - |
| Publier | - | - | - | P | - | V (première publication) | - | - | - |
| Modifier une séance publiée | - | - | - | M | - | V (au-delà du seuil) | - | - | - |
| Déclarer une absence ou un empêchement | - | C (soi) | C (soi) | C | - | - | - | - | - |
| Demander une modification | C (via enseignant) | C | C | - | C | - | - | - | - |
| Relire par lien | - | L | - | - | - | - | - | - | - |
| Exporter (ICS, CSV) | L (soi) | L (soi) | L (soi) | L, tout | L | L | L | L | L |
| Lancer un calcul coordonné multi-départements | - | - | - | C (avec accord des autres responsables) | - | - | - | - | C, V |
| Rattrapages | C (demande) | C | - | C, V | - | - | - | L | - |

## Écrans

1. Mon emploi du temps (semaine)
2. Emploi du temps d'un groupe, d'un enseignant, d'une salle
3. Détail d'une séance
4. Paramétrage du planning (règles, créneaux, poids)
5. Vérification avant calcul
6. Génération (lancement et suivi)
7. Brouillons et comparaison
8. Éditeur de brouillon
9. Rapport de vérification
10. Explication d'un échec
11. Relecture par les enseignants
12. Publication
13. Modifications en cours d'année et replanification
14. Journal des changements
15. Diffusion et export
16. Rattrapages et séances exceptionnelles
17. Calcul coordonné multi-départements

### 1. Mon emploi du temps

- **But** : voir sa semaine en 1 clic.
- **Contenu** : vue semaine par défaut avec alternative liste par jour (équivalente en fonction), vue jour, vue mois. Chaque séance : heure de début et fin, intitulé complet de la matière, type (CM, TD, TP, évaluation, SAÉ), salle et site, enseignant (étudiant) ou groupe (enseignant), mention « Annulée », « Déplacée », « Modifiée » en texte. Étudiant alternant : les semaines entreprise sont affichées en texte (« Semaine en entreprise »), la numérotation civile et celle de formation sont distinctes. Barre latérale : filtres (type, matière), mini-calendrier, abonnement ICS.
- **Actions** : naviguer au clavier (flèches, `T` aujourd'hui) ; ouvrir une séance ; filtrer ; calques cochables (mon planning, groupe, salle) ; s'abonner ; imprimer.
- **États** : chargement (squelette de la grille), vide (« Aucune séance cette semaine. Prochaine séance : lundi 18 janvier à 8 h. »), planning non publié (« L'emploi du temps du semestre n'est pas encore publié. Date prévue : … »), erreur.

### 2. Plannings d'un groupe, d'un enseignant, d'une salle

- **Contenu** : mêmes vues, ciblées. Pour un enseignant : service réalisé et restant ; pour une salle : taux d'occupation et créneaux libres.
- **Actions** : changer d'objet par sélecteur, comparer deux plannings superposés (calques).
- **États** : objet sans séance, accès refusé.

### 3. Détail d'une séance

- **Contenu** : matière avec code et intitulé, type, date, horaire, durée, groupes, enseignants (avec fraction si co-enseignement), salle (lien vers 07), séance précédente et suivante dans la progression, état (Prévue, Placée, Publiée, Modifiée, Annulée, Réalisée), historique des changements.
- **Liens imbriqués** : « Cours du jour » (03), « Matériel à emprunter pour ce cours » (02), « Faire l'appel » (08, enseignant), « Évaluation et notes » (08), « Salle » (07), « Fiche matière » (04). Un lien est masqué si le module est désactivé.
- **Actions** : ajouter à son agenda ; signaler un problème ; (enseignant) déclarer une absence ; (responsable) modifier.
- **États** : séance annulée avec motif et séance de remplacement proposée, séance sans contenu lié.

### 4. Paramétrage du planning

- **Contenu** : grille horaire (créneaux types, pauses, horaires du département), durée de séance par type, règles dures activées (voir liste), contraintes souples et poids, règles propres au département (par exemple jour réservé), temps de trajet, plafonds (heures par jour, par semaine), profils de génération (rapide, équilibré, approfondi), calendrier de référence (01).
- **Actions** : modifier ; versionner (chaque jeu de paramètres est versionné et daté) ; comparer deux versions ; dupliquer ; restaurer.
- **États** : paramétrage incohérent (message avec règle fautive), jeu de paramètres utilisé par un brouillon publié (non modifiable, on crée une nouvelle version).

### 5. Vérification avant calcul

- **But** : détecter avant calcul tout ce qui rendra la génération impossible ou douteuse.
- **Contenu** : liste de contrôles (calendrier validé, maquette verrouillée, contraintes décidées, volumes cohérents, capacités de salles suffisantes, enseignants rattachés, groupes sans effectif, salles disponibles) avec état Réussi, Avertissement, Bloquant, et lien pour corriger.
- **Actions** : relancer la vérification ; ouvrir l'écran à corriger ; forcer en cas d'avertissement (journalisé).
- **États** : bloquant : le lancement du calcul est impossible.

### 6. Génération

- **Contenu** : choix du périmètre (département, semestre, parcours ; semaines à planifier), mode (somme pondérée, paliers de priorité, trois étages), profil, nombre de graines, limite de temps, brouillon de départ (pour replanification minimale). Suivi : progression en texte (étape, temps écoulé, meilleure solution), file d'attente (une génération par organisation à la fois).
- **Actions** : lancer ; annuler ; mettre en file ; ouvrir le résultat.
- **États** : en file (position affichée), en cours, terminée (n brouillons), échec (voir écran 10), annulée. Le résultat est toujours un brouillon : il ne touche jamais le planning en service.

### 7. Brouillons et comparaison

- **Contenu** : liste des brouillons avec auteur, date, graine, version du moteur, version des paramètres, indicateurs de qualité (trous dans la journée, journées longues, contraintes souples non tenues, écart à la progression, équité des créneaux défavorables, nombre de salles changeantes), état (Brouillon, En relecture, Candidat, Publié, Rejeté).
- **Actions** : ouvrir ; comparer deux brouillons (écarts séance par séance et indicateurs côte à côte) ; rejouer à l'identique (même graine et mêmes données figées) ; rejeter ; désigner candidat.
- **États** : un seul brouillon, aucun brouillon.

### 8. Éditeur de brouillon

- **Contenu** : grille de séances, liste des séances non placées, panneau de contrôle des règles qui se met à jour à chaque déplacement (règles dures violées, contraintes souples affectées).
- **Actions** : déplacer une séance (commande « Déplacer vers… » : choix du jour, de l'heure, de la salle ; glisser-déposer facultatif) ; échanger deux séances ; verrouiller une séance (le solveur ne la déplacera plus) ; relancer le calcul sur une partie ; annuler et rétablir.
- **Règle** : un déplacement qui viole une règle dure est refusé avec explication ; une dérogation est possible par le responsable avec motif, listée dans le rapport.
- **États** : conflit (enseignant et salle) affiché immédiatement, conflit d'édition entre deux utilisateurs.

### 9. Rapport de vérification

- **But** : preuve que le planning respecte les règles.
- **Contenu** : indépendant du solveur (un second programme relit le résultat et recompte chaque règle). Pour chaque règle dure : nombre de contrôles, violations (0 attendu), dérogations avec auteur et motif. Pour chaque contrainte d'enseignant acceptée : respectée ou non, avec pondération. Indicateurs de qualité. Empreinte des données d'entrée, graine, version du moteur, version des paramètres.
- **Actions** : télécharger en PDF et CSV ; ouvrir une violation ; signer la publication (le responsable atteste avoir lu).
- **États** : violation présente (publication bloquée), dérogation (publication possible avec confirmation).

### 10. Explication d'un échec

- **Contenu** : quand aucune solution n'existe, énoncé en langage clair d'un ensemble minimal de contraintes en conflit (« L'enseignant X ne peut pas enseigner le mercredi, mais les 24 heures de TP de la matière Y doivent avoir lieu les mercredis en salle Z »), avec chaque contrainte liée à sa source (règle, contrainte d'enseignant, salle, calendrier) et suggestions d'assouplissement.
- **Actions** : ouvrir la source ; assouplir une règle (nouveau jeu de paramètres) ; transmettre au chef ; relancer.
- **États** : échec par limite de temps sans preuve d'infaisabilité (message distinct : « Aucune solution trouvée dans le temps imparti »), erreur technique (identifiant d'incident).

### 11. Relecture par les enseignants

- **Contenu** : lien de relecture à durée limitée pour les enseignants concernés, vue de leurs séances, bouton « Signaler un problème » sur chaque séance avec motif, sans modification possible.
- **Actions** : l'enseignant signale ; le responsable traite ; clôture de la relecture à date fixée.
- **États** : relecture fermée, lien expiré.

### 12. Publication

- **Contenu** : récapitulatif (périmètre, nombre de séances, rapport de vérification, indicateurs, différences avec le planning en service), choix de date d'effet, option de diffusion (notifications, ICS, export vers l'outil externe).
- **Actions** : publier ; programmer ; annuler avant effet. Première publication d'un semestre : validation du chef de département.
- **États** : rapport avec violation (blocage), notification en cours d'envoi, export externe en file.

### 13. Modifications en cours d'année et replanification

- **Contenu** : demandes de modification (absence d'enseignant, salle perdue, nouvelle contrainte, séance à ajouter, rattrapage), avec impact estimé. Outil de **replanification minimale** : recalcul en déplaçant le moins de séances possible, avec liste des changements proposés et option « Simuler avant publication ».
- **Actions** : ouvrir une demande ; lancer une replanification sur une ou deux semaines ; accepter ou refuser les changements séance par séance ; publier.
- **États** : replanification impossible sans déplacer plus que le seuil (alerte), impact élevé (validation du chef).

### 14. Journal des changements

- **Contenu** : tous les changements d'un planning publié : séance, avant, après, auteur, motif, date, notifications envoyées.
- **Actions** : filtrer ; exporter. Visible de l'enseignant pour ses séances, de l'étudiant pour son groupe (version simplifiée).

### 15. Diffusion et export

- **Contenu** : flux ICS par personne, groupe, salle (URL secrète révocable), exports CSV et ICS, export vers un autre logiciel (Celcat, Hyperplanning, ADE) avec file d'attente et état de chaque envoi, API à clé documentée.
- **Actions** : copier le lien ; régénérer le jeton (invalide l'ancien) ; lancer un export ; relancer un envoi en échec.
- **États** : export externe en échec (message, nouvelle tentative), jeton révoqué.

### 16. Rattrapages et séances exceptionnelles

- **Contenu** : formulaire de séance supplémentaire (matière, groupes, enseignants, durée, plage de dates, salle) ; proposition automatique de créneaux communs libres pour tous les participants.
- **Actions** : proposer ; accepter ; publier.
- **États** : aucun créneau commun (explication des blocages).

### 17. Calcul coordonné

- **Contenu** : sélection de plusieurs départements qui partagent enseignants ou salles, accord de chaque responsable, génération conjointe, rapport commun, répartition des séances par département.
- **États** : un département n'a pas verrouillé sa maquette (blocage), enseignant sans rattachement.

## Champs

### Séance

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Matière | référence | O | |
| Séance de progression | référence | N | Rang respecté. |
| Type | énumération | O | CM, TD, TP, Évaluation, SAÉ, Projet, Événement. |
| Date, début, fin | date, heure | O | Dans le calendrier (période de cours), grille du département, durée du type. |
| Groupes | liste de références | O | Un groupe n'a qu'une séance à la fois. |
| Enseignants | liste de (personne, fraction) | O | Un enseignant n'a qu'une séance à la fois. |
| Salle | référence | O pour séance présentielle | Capacité ≥ effectif, type et équipement conformes, disponibilité. |
| Modalité | énumération | O | Présentiel, Distanciel, Hybride. |
| État | énumération | O | Prévue, Placée, Publiée, Modifiée, Annulée, Réalisée. |
| Verrouillée | booléen | N | |
| Motif de modification ou d'annulation | texte | O si Modifiée ou Annulée | |

### Jeu de paramètres

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Nom, version | texte, entier | O | Version automatique. |
| Créneaux types | liste de (début, fin) | O | Sans chevauchement. |
| Règles dures actives | liste | O | Règles essentielles non désactivables (un enseignant, une cohorte et une salle à un seul endroit à la fois). |
| Contraintes souples et poids | liste de (règle, poids) | O | Poids entier de 0 à 100. |
| Plafond d'heures par jour et par semaine | entier | N | |
| Règles propres au département | liste | N | |

### Génération

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Périmètre | référence | O | Verrouillé en prévisionnel (04). |
| Mode | énumération | O | Somme pondérée, Paliers, Trois étages. |
| Graine | entier | N | Aléatoire sinon, toujours enregistrée. |
| Limite de temps | durée | O | 1 min à 4 h. |
| Paramètres | référence | O | Version figée. |
| Brouillon de départ | référence | N | Pour replanification. |

### Modification demandée

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Type | énumération | O | Absence, Salle indisponible, Nouvelle contrainte, Séance ajoutée, Rattrapage, Autre. |
| Séances concernées | liste | O | |
| Période | période | O | |
| Motif | texte | O | |
| Demandeur | référence | O | |

## Parcours principaux

1. **Générer un semestre** : le responsable EDT vérifie, lance, suit, ouvre les brouillons, compare, désigne un candidat.
2. **Relire** : il ouvre la relecture, les enseignants signalent des problèmes, il corrige, relance sur une partie.
3. **Publier** : il vérifie le rapport, le chef valide la première publication, le planning prend effet, les notifications partent, ICS et exports suivent.
4. **Consulter sa semaine** (étudiant) : « ma journée » puis « ma semaine » en 1 clic ; ouverture d'une séance ; cours du jour ; matériel.
5. **Absence d'un enseignant** : il déclare son absence sur ses séances ; le responsable reçoit une demande avec impact ; il lance une replanification minimale ; il simule, publie, tout le monde est notifié.
6. **Perte d'une salle** : le gestionnaire (07) la déclare indisponible ; les séances impactées sont listées ; replanification des salles seulement (salle changée, horaire conservé) si possible.
7. **Rattrapage** : un enseignant propose un rattrapage, le système propose les créneaux communs libres, le responsable choisit et publie.
8. **Calcul coordonné** : deux départements partageant des enseignants et des salles génèrent ensemble.
9. **Rejouer un brouillon** : même graine, mêmes paramètres figés, même résultat (hors limite de temps documentée).
10. **Relire un échec** : la génération échoue, l'explication nomme les contraintes en conflit, le responsable assouplit une règle avec accord du chef, relance.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Génération terminée ou échouée | Initiateur | Fin | Oui |
| Relecture ouverte | Enseignants concernés | Ouverture | Oui |
| Problème signalé en relecture | Responsable EDT | Signalement | Non |
| Planning publié | Étudiants, enseignants du périmètre | Publication | Oui |
| Séance modifiée, déplacée, annulée | Étudiants et enseignants concernés | Publication d'un changement | Oui |
| Replanification proposée | Enseignants concernés (avant publication) | Si changement important | Non |
| Salle changée | Concernés | Changement | Oui |
| Export externe en échec | Responsable EDT | Échec | Oui |
| Demande de modification reçue | Responsable EDT | Création | Oui |
| Séance de rattrapage proposée | Étudiants et enseignants | Publication | Oui |

Chaque notification de modification précise : quoi, avant, après, motif, avec dates absolues. Le flux ICS suit les changements.

## Liens avec les autres modules

- **01 Référentiel** : calendrier, groupes, rythmes d'alternance, bâtiments, personnes.
- **04 Prévisionnel** : séances à placer, progression, répartition, besoins logistiques ; retour d'avancement (séances réalisées).
- **05 Contraintes** : contraintes acceptées seules en entrée ; rapport citant chacune.
- **07 Salles** : salles, capacités, équipements, réservations ponctuelles, conflits.
- **02 Matériel** : « matériel à emprunter pour ce cours » ; séance annulée signale les emprunts.
- **03 Cours** : cours du jour.
- **08 Scolarité** : appel, absences, évaluation et notes, examens (planifiés ici ou dans 08 selon paramétrage), aménagements (salles accessibles, tiers-temps).
- **09 Administration** : connecteurs Celcat, Hyperplanning, ADE, ICS, API ; paramètres du solveur.

## Règles d'accessibilité spécifiques

- Toute vue en grille a une alternative en liste par jour d'égale fonction. Ni l'une ni l'autre ne demande de glisser-déposer.
- Les cellules de séance portent un nom complet (« Réseaux, TP, mardi 12 janvier, 10 h à 12 h, salle 204 »). Les états (annulée, déplacée) sont en texte et par forme, pas par couleur seule.
- Navigation de grille aux flèches, Entrée ouvre la séance, `Échap` revient à la grille.
- Le déplacement d'une séance se fait par commande textuelle, avec annonce du résultat du contrôle de règles.
- Le panneau de contrôle de règles est une région `aria-live="polite"`.
- Les semaines en entreprise (alternance) sont annoncées en toutes lettres.
- Les rapports en PDF sont balisés (PDF accessible) ; les CSV ont des en-têtes.
- Planning mobile : liste par jour, pas de grille horizontale à faire défiler.

## Cas limites

- Séance sur deux jours ou à cheval sur la pause : refusée sauf type autorisé (intensif).
- Semaine à fériés multiples : séances replacées selon règle de rattrapage de jour (par exemple « jeudi suit le planning du lundi »), paramétrable.
- Enseignant avec séances dans deux départements : conflit détecté entre les deux plannings, y compris si l'un est en brouillon.
- Groupes demi-groupes (A et B) en alternance de semaines : séances alternées distinctes, jamais fusionnées.
- Séance déplacée après que des emprunts ont été validés : emprunts conservés, étudiants prévenus du nouvel horaire.
- Modification de dernière minute (moins de 24 h) : notification de niveau Urgent, canal immédiat, motif obligatoire.
- Salle partagée avec une autre composante : disponibilité relue à chaque génération, le conflit avec une réservation extérieure est bloquant.
- Génération longue qui dépasse la limite : meilleure solution disponible conservée avec mention « solution non prouvée optimale ».
- Résultats non identiques à graine égale sous limite de temps : documenté, le brouillon conserve sa propre trace et seuls les brouillons enregistrés sont « rejouables » ; la comparaison des écarts est disponible.
- Planning publié et jeu de paramètres modifié : aucun effet rétroactif.
- Deux responsables EDT qui publient en même temps : un verrou de publication, le second voit « Publication en cours par … ».
- Étudiant sans groupe affecté : message explicatif et lien vers le secrétariat.

## Critères d'acceptation

- **EDT-CA-01** : Étant donné une génération réussie, quand le rapport de vérification est ouvert, alors chaque règle dure active affiche son nombre de contrôles et 0 violation, et le rapport est produit par un programme distinct du solveur.
- **EDT-CA-02** : Étant donné un brouillon avec une violation de règle dure, quand le responsable tente de publier, alors la publication est refusée avec la liste des violations.
- **EDT-CA-03** : Étant donné un brouillon publié, quand on le rejoue avec la même graine, les mêmes paramètres et les mêmes données figées, alors le résultat est identique séance par séance (dans les conditions sans limite de temps atteinte).
- **EDT-CA-04** : Étant donné une génération infaisable, quand elle se termine, alors l'écran d'explication nomme un ensemble minimal de contraintes en conflit en langage clair avec un lien vers chaque source.
- **EDT-CA-05** : Étant donné une contrainte d'enseignant non décidée, quand une génération est lancée, alors elle n'est pas prise en compte et le rapport la signale.
- **EDT-CA-06** : Étant donné une absence déclarée, quand le responsable lance une replanification minimale sur une semaine, alors le nombre de séances déplacées est affiché et seuls les changements acceptés sont publiés.
- **EDT-CA-07** : Étant donné une séance publiée modifiée, quand le changement est publié, alors les étudiants et enseignants concernés sont notifiés avec avant, après, motif, et le flux ICS reflète le changement en moins de 15 minutes.
- **EDT-CA-08** : Étant donné un étudiant, quand il ouvre une séance, alors les liens « Cours du jour » et « Matériel à emprunter » mènent à la bonne page en un clic, et sont absents si le module correspondant est désactivé.
- **EDT-CA-09** : Étant donné une vue semaine, quand un utilisateur de lecteur d'écran passe en vue liste, alors il retrouve exactement les mêmes séances avec les mêmes informations.
- **EDT-CA-10** : Étant donné un alternant, quand il consulte une semaine en entreprise, alors elle est étiquetée en texte, et la semaine de formation et la semaine civile sont indiquées séparément.
- **EDT-CA-11** : Étant donné deux départements partageant un enseignant, quand une génération coordonnée est lancée, alors aucune séance de cet enseignant ne se chevauche entre les deux départements.
- **EDT-CA-12** : Étant donné une première publication d'un semestre, quand le responsable publie sans validation du chef, alors l'action est refusée et la demande de validation part au chef.
- **EDT-CA-13** : Étant donné un jeton ICS régénéré, quand l'ancien lien est utilisé, alors il est refusé.
- **EDT-CA-14** : Étant donné deux brouillons, quand le responsable les compare, alors il voit les indicateurs côte à côte et la liste des séances qui diffèrent.
- **EDT-CA-15** : Étant donné une salle de capacité 30 et un groupe de 34, quand le responsable place la séance, alors l'éditeur refuse la salle avec la règle de capacité citée.
- **EDT-CA-16** : Étant donné un jeu de test d'un département, de cinq départements et d'un IUT, quand une génération est lancée à chaque version du moteur, alors les temps et la qualité sont enregistrés et comparés aux cibles.

## Points ouverts

- **[Ouvert]** Cibles de temps de génération par taille (à fixer après mesure sur cal-iut).
- **[Ouvert]** Positionnement des examens : dans 06 ou dans 08 (proposition : le calendrier d'examens vit en 08 et appelle le solveur de 06 pour les salles et surveillants).
- **[Ouvert]** Règle de rattrapage de jour férié par défaut.
- **[Ouvert]** Seuil de séances déplacées qui impose la validation du chef.
- **[Ouvert]** Interopérabilité : sens de la synchronisation avec Celcat pendant la transition (écriture seule, ou lecture aussi).
