# 04 - Prévisionnel et services

## Objectif

Tenir la maquette de chaque semestre et parcours, les fiches matières, la progression prévue des séances, la répartition des heures entre enseignants, les services en heures équivalent TD (HETD), les heures des vacataires et l'avancement réel (prévu contre réalisé). Ce module est la source de tout ce que l'emploi du temps doit placer. Le responsable de l'emploi du temps le pilote en lecture et verrouille les données avant la génération.

L'interface est conçue à partir du besoin métier, la plateforme existante n'ayant pas été consultée **[Ouvert]**.

## Rôles et droits

| Fonction | Étudiant | Enseignant | Vacataire | Resp. formation | Resp. EDT | Chef dép. | Secrétariat | Direction IUT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Maquette | L (sa promotion) | L | L (ses matières) | L, C, M, V | L, M (volumes pour placement) | L, M, V | L | L |
| Fiche matière | L (résumé) | L, M (ses matières) | L (ses matières) | L, C, M, V | L, V (logistique) | L, M, V | L | L |
| Progression | L (résumé) | L, M (ses matières) | L | L, M, V | L | L | - | L |
| Répartition des heures | - | L (soi), M (matière dont il est responsable) | L (soi) | L, M, V | L | L, M, V | - | L |
| Services enseignants | - | L (soi) | L (soi) | L (Dép.) | L (Dép.) | L, M, V | L | L |
| Heures de vacataire (déclaration, validation) | - | - | C, M (soi) | V | - | V | L, C (pour paie) | - |
| Avancement | L (ses matières, résumé) | L (ses matières) | L | L | L | L | L | L |
| Contrôle qualité | - | - | - | L | L | L | - | L |
| Verrouillage avant génération | - | - | - | - | V | - | - | - |
| Variantes de maquette par promotion | - | - | - | C, M | L | V | - | - |

Les trois niveaux de saisie : l'enseignant renseigne sa matière, le responsable de formation valide, le responsable de l'emploi du temps verrouille et déclenche la génération.

## Écrans

1. Tableau de pilotage du prévisionnel
2. Maquette d'un semestre
3. Fiche matière
4. Équipe pédagogique et répartition
5. Progression
6. Besoins logistiques et souhaits de placement
7. Évaluations d'une matière
8. Service d'un enseignant
9. Vue des services du département
10. Heures de vacataires
11. Avancement (prévu contre réalisé)
12. Contrôle qualité
13. Comparaison entre années et historique
14. Verrouillage et passage à la génération

### 1. Tableau de pilotage

- **Contenu** : indicateurs en texte : nombre de matières par état (Brouillon, À valider, Validée, Verrouillée), matières sans responsable, volumes incohérents, progression non définie, services hors tolérance, vacataires sans contrat. Échéance de la campagne.
- **Actions** : ouvrir la liste filtrée correspondante ; relancer les enseignants en retard.
- **États** : année non ouverte, aucune matière (« Importez la maquette ou dupliquez l'année précédente »), chargement.

### 2. Maquette d'un semestre

- **But** : une ligne par matière, modifiable en ligne.
- **Contenu** : tableau par semestre et parcours : code, intitulé complet, UE et compétences, volumes CM, TD, TP, PTUT, projet (en heures ou en séances, avec durée de séance), nombre de groupes TD et TP, responsable, coefficients, statut. Totaux par type, par UE et par semestre, comparés au volume réglementaire du diplôme.
- **Actions** : modifier une cellule au clavier ; ajouter une matière ; importer la maquette officielle ; exporter ; basculer entre variantes de maquette (promotion, année) ; ouvrir la fiche.
- **États** : cellule invalide (message en ligne, valeur conservée), conflit de modification, aucun volume saisi, export en cours.

### 3. Fiche matière

- **Contenu** : code, intitulé, semestre, parcours, compétences et UE visées avec coefficients, objectifs d'apprentissage, prérequis, volumes, durée des séances, nombre de groupes et effectifs, modalités d'évaluation et pondération, statut (Brouillon, À valider, Validée, Verrouillée, Hors service). Bandeau d'état de validation et d'incomplétude : champs obligatoires manquants avec lien.
- **Actions** : enregistrer ; soumettre à validation ; valider ou renvoyer avec commentaire (responsable de formation) ; verrouiller (responsable EDT) ; dupliquer vers l'année suivante ; mettre hors service.
- **États** : verrouillée (lecture seule avec motif et bouton « Demander la réouverture »), conflit, erreur.

### 4. Équipe pédagogique et répartition

- **Contenu** : responsable, intervenants, répartition des volumes par enseignant et par type (CM, TD, TP, PTUT), blocs de contenu (qui enseigne quels chapitres), vacataires, co-enseignement (deux enseignants sur la même séance, avec fraction d'heures de chacun). Total réparti contre total attendu, écart affiché en texte.
- **Actions** : ajouter un intervenant (annuaire central, tous départements) ; répartir ; marquer un bloc ; proposer un binôme.
- **États** : volumes non entièrement répartis (avertissement), enseignant d'un autre département (indication du département), enseignant en dépassement de service (alerte non bloquante).

### 5. Progression

- **Contenu** : liste ordonnée de séances prévues : titre, type (CM, TD, TP, évaluation, SAÉ), durée, objectifs, notions, ressources liées (pages de cours, 03), évaluation associée, dépendances (avant et après) entre séances et entre matières, fenêtre de dates facultative.
- **Actions** : réordonner par boutons et clavier (glisser-déposer facultatif) ; ajouter, scinder, fusionner des séances ; définir une dépendance ; générer une progression à partir d'un modèle ; copier depuis l'année précédente.
- **États** : somme des durées différente du volume de la matière (avertissement avec écart), dépendance circulaire (erreur bloquante avec chemin affiché), progression non définie (la matière figure au contrôle qualité).

### 6. Besoins logistiques et souhaits de placement

- **Contenu** : type de salle, équipement, logiciels, matériel à faire emprunter (02), contraintes de durée continue, intensifs ; souhaits : semaines préférées, périodes à éviter, regroupements, commentaires pour le responsable EDT avec justification.
- **Actions** : renseigner ; justifier.
- **Règle** : les souhaits de placement de matière sont distincts des contraintes personnelles d'enseignant (05) ; ils sont instruits de la même manière quand ils réduisent les possibilités.

### 7. Évaluations d'une matière

- **Contenu** : liste d'évaluations (forme, date visée ou fenêtre, barème, pondération, rattrapage), lien vers la saisie de notes (08) et le calendrier d'examens.
- **Actions** : créer, modifier, lier à une séance de progression. Une évaluation est placée après le contenu qu'elle évalue.

### 8. Service d'un enseignant

- **Contenu** : tableau : matières, type, volume, coefficient HETD, total en HETD ; total dû, décharges, solde (en dépassement ou sous-service) avec indication textuelle, heures complémentaires. Vue par année. Pour un enseignant multi-départements, détail par département et total.
- **Actions** : demander une correction ; exporter ; (chef de département) ajuster une décharge, fixer une dotation.
- **États** : service non calculé tant que les répartitions ne sont pas validées, alerte de dépassement (« 14 HETD au-dessus du service »), sous-service.

### 9. Vue des services du département

- **Contenu** : tableau de tous les enseignants avec solde, filtres par statut ; totaux département ; budget d'heures prévu contre alloué ; heures de vacataires.
- **Actions** : trier ; exporter ; ouvrir un service ; valider la campagne de services (chef).
- **États** : budget dépassé (avertissement chiffré), vide.

### 10. Heures de vacataires

- **Contenu** : pour chaque vacataire, séances prévues, séances réalisées (alimentées par l'emploi du temps et l'appel), heures déclarées, heures validées, état de la déclaration (À déclarer, Déclarée, Validée, Transmise à la paie, Contestée), date de transmission.
- **Actions** : le vacataire déclare des heures non issues du planning (surveillance, jury, préparation) avec motif ; le responsable de formation valide ; le secrétariat transmet à la paie (export) ; correction avec trace.
- **États** : heures déclarées hors séance sans motif (refus), écart entre heures planifiées et réalisées, vacataire sans contrat saisi (blocage de validation).

### 11. Avancement

- **But** : combler le manque principal : séances réalisées contre prévues.
- **Contenu** : par matière : séances prévues, placées, réalisées, annulées, rattrapées ; heures restantes ; écart ; alerte de retard sur la progression. Alimenté par l'emploi du temps publié et par l'appel de l'enseignant. Vue cumul département.
- **Actions** : filtrer ; ouvrir la matière ; proposer un rattrapage (route vers 06) ; déclarer une séance réalisée autrement (visio, hors planning).
- **États** : aucune séance réalisée en début d'année, données partielles (appel non fait sur N séances : liste).

### 12. Contrôle qualité

- **Contenu** : listes avec lien de correction : modules sans responsable, sans progression, volumes incohérents (somme des séances différente), matières sans compétence ou coefficient, enseignants non rattachés, groupes sans effectif, matières validées modifiées depuis, vacataires sans contrat.
- **Actions** : ouvrir la matière à corriger ; marquer une anomalie comme « acceptée » avec motif.
- **États** : vide (« Aucune anomalie. »).

### 13. Comparaison entre années et historique

- **Contenu** : comparaison de maquettes (écarts de volumes, coefficients), historique champ par champ (qui, quoi, quand), versions par année.
- **Actions** : filtrer ; restaurer une valeur (avec confirmation) ; exporter.

### 14. Verrouillage avant génération

- **But** : bloquer l'entrée du solveur sur une base incomplète.
- **Contenu** : liste des champs obligatoires manquants par matière, bloquants, chacun avec lien vers l'écran à corriger ; compteur de matières prêtes. Le responsable EDT verrouille un périmètre (département, semestre, parcours) quand tout est vert.
- **Actions** : verrouiller ; déverrouiller avec motif (journalisé) ; lancer la génération (06).
- **États** : bloqué (liste), prêt.

## Champs

### Matière (fiche)

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Code | texte | O | Unique par année et département, 2 à 12 caractères. |
| Intitulé | texte | O | 3 à 150 caractères. Toujours affiché avec le code. |
| Type | énumération | O | Ressource, SAÉ, Portfolio, Stage, PTUT, Autre. |
| Semestre | référence | O | |
| Parcours | liste de références | N | Obligatoire si la promotion en comporte. |
| UE et compétences visées | liste de (UE, coefficient) | O | Coefficients ≥ 0, somme cohérente avec la source. |
| Objectifs d'apprentissage | liste de textes | N | |
| Prérequis | liste de références | N | Matières antérieures. |
| Volumes CM, TD, TP, PTUT, projet | décimal | O (au moins un > 0) | En heures, ≥ 0, multiples du pas de séance. |
| Durée de séance | durée | O | Défaut du département (1 h 30). 30 min à 8 h. |
| Nombre de groupes TD, TP | entier | O si TD ou TP > 0 | ≥ 1. |
| Effectif prévu par groupe | entier | N | ≥ 1. |
| Responsable | référence | O | Enseignant permanent du département. |
| Modalités d'évaluation | liste de (forme, pondération) | O | Pondérations = 100 %. |
| Statut | énumération | O | Brouillon, À valider, Validée, Verrouillée, Hors service. |

### Répartition

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Matière | référence | O | |
| Enseignant | référence | O | Annuaire central. |
| Type | énumération | O | CM, TD, TP, PTUT, Projet. |
| Heures | décimal | O | > 0. Somme par type ≤ volume du type ; écart signalé. |
| Groupes concernés | liste | N | |
| Co-enseignement | booléen et fraction | N | Fraction entre 0 et 1. |
| Bloc de contenu | texte | N | |

### Séance prévue (progression)

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Titre | texte | O | |
| Type | énumération | O | CM, TD, TP, Évaluation, SAÉ, Projet. |
| Durée | durée | O | Multiple du pas. |
| Rang | entier | O | Unique dans la matière. |
| Objectifs, notions | listes de textes | N | |
| Ressources liées | liste de références | N | Pages du module cours. |
| Évaluation associée | référence | N | |
| Dépendances | liste de références | N | Acyclique. |
| Fenêtre de dates | période | N | Dans l'année, hors vacances si type cours. |

### Coefficients HETD

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Type d'enseignement | énumération | O | CM, TD, TP, PTUT, Projet, Encadrement de stage. |
| Coefficient | décimal | O | > 0. Défauts proposés : CM 1,5 ; TD 1 ; TP 1 **[Ouvert]**. |
| Statut concerné | énumération | O | Titulaire, Contractuel, Vacataire. |
| Valable pour l'année | référence | O | |

### Service enseignant

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Enseignant, année | références | O | |
| Service dû | décimal (HETD) | O | ≥ 0. |
| Décharges | liste de (motif, HETD) | N | |
| Heures réalisées, planifiées, prévues | décimaux | O | Calculés. |
| Tolérance de dépassement | décimal | N | Paramètre du département. |

### Déclaration de vacation

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Vacataire | référence | O | |
| Séance liée | référence | N | Présente si issue du planning. |
| Date, durée, type | date, durée, énumération | O | Durée > 0. |
| Motif | texte | O si hors séance | |
| État | énumération | O | Voir écran 10. |

## Parcours principaux

1. **Ouvrir la campagne** : le chef de département duplique la maquette de l'année précédente, ajuste les volumes, notifie les enseignants.
2. **Renseigner sa matière** : l'enseignant ouvre sa fiche, complète volumes, évaluations, besoins, progression, soumet à validation.
3. **Valider** : le responsable de formation relit, renvoie avec commentaire ou valide.
4. **Répartir les heures** : le responsable de la matière répartit entre intervenants ; l'écart avec le volume est visible en direct ; le service des enseignants se met à jour.
5. **Préparer la génération** : le responsable EDT ouvre le verrouillage, corrige les bloquants par les liens, verrouille le périmètre.
6. **Suivre l'avancement** : en cours de semestre, l'enseignant fait l'appel, la séance devient « réalisée », l'avancement se met à jour ; une alerte de retard est envoyée si l'écart dépasse le seuil.
7. **Gérer un vacataire** : affectation sur une matière, séance placée, réalisation constatée, déclaration, validation, transmission à la paie.
8. **Clôturer le service** : à la fin de l'année, le chef de département valide les services, les soldes sont figés et exportés.
9. **Rouvrir une matière verrouillée** : l'enseignant demande la réouverture avec motif ; le responsable EDT accepte ; les séances placées impactées sont listées.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Campagne ouverte | Enseignants, responsables | Ouverture | Oui |
| Fiche à compléter avant échéance | Responsable de matière | J-7, J-2 | Oui |
| Fiche soumise | Responsable de formation | Soumission | Non |
| Fiche validée ou renvoyée | Enseignant | Décision | Oui |
| Périmètre verrouillé ou rouvert | Responsables de matières | Action | Oui |
| Heures réparties à votre nom | Enseignant | Répartition | Oui |
| Dépassement de service | Enseignant, chef | Seuil dépassé | Oui |
| Retard de progression | Enseignant, responsable de formation | Écart au seuil | Non |
| Déclaration de vacation à valider | Responsable de formation | Dépôt | Oui |
| Vacation validée ou contestée | Vacataire | Décision | Oui |

## Liens avec les autres modules

- **01 Référentiel** : UE, compétences, calendrier, groupes, personnes.
- **05 Contraintes** : les contraintes d'un enseignant s'appliquent à ses matières ; l'impact est calculé sur les volumes d'ici.
- **06 Emploi du temps** : les séances à placer viennent de la progression ; l'avancement vient du planning publié ; les modifications de planning mettent à jour l'avancement.
- **03 Cours** : chaque matière a un espace de cours ; les séances de progression sont liées à des pages.
- **02 Matériel** : besoins de matériel par séance.
- **07 Salles** : types de salles et équipements requis.
- **08 Scolarité** : évaluations, notes, compétences, validation d'UE.
- **09 Administration** : import Prévisio, coefficients HETD, paramètres du département.

## Règles d'accessibilité spécifiques

- Le tableau de maquette est un vrai tableau avec en-têtes de lignes et de colonnes, navigation par flèches, édition de cellule annoncée (« Volume TD, Réseaux, 24 heures »).
- Les alertes (dépassement, sous-service, incohérence) sont écrites en phrases, avec pictogramme et texte, jamais seulement une couleur.
- La progression est une liste ordonnée avec boutons « Monter », « Descendre » et « Déplacer à la position… ».
- Les totaux sont lus avec leur étiquette (« Total TD du semestre 3 : 312 heures, attendu 320 »).
- Pas de tableau plus large que l'écran sans alternative : en mobile, une fiche par matière en liste.
- Codes de matière toujours accompagnés de leur intitulé.

## Cas limites

- Matière avec volumes en séances de durée différente (2 h, 3 h, 4 h 30) : le pas de séance est par matière, l'écart d'arrondi est affiché.
- Enseignant intervenant dans deux départements : service dû unique, réparti entre départements, les deux chefs voient le total mais ne modifient que leur part.
- Enseignant à temps partiel ou en décharge : service dû ajusté, jamais négatif.
- Matière partagée entre deux parcours : une seule fiche, séances communes marquées, groupes distincts.
- Co-enseignement : deux enseignants sur une séance, heures comptées selon la fraction (par défaut 100 % chacun dans le service si le département le décide) **[Ouvert]**.
- Volume de CM saisi mais aucun amphi disponible : avertissement porté à la logistique.
- Séance réalisée sans appel : signalée comme « à confirmer » avant d'entrer dans le service.
- Matière verrouillée dont un enseignant quitte l'IUT : remplacement par le chef de département avec journalisation, séances futures réaffectées.
- Séance annulée et non rattrapée : visible comme heures non faites, l'avancement l'indique, le service réalisé baisse.
- Variantes de maquette par année ou promotion : deux promotions simultanées avec maquettes différentes, comparaison disponible.
- Heures de vacataire contestées : l'état « Contestée » conserve la trace et ouvre un fil de discussion.

## Critères d'acceptation

- **PRE-CA-01** : Étant donné une matière dont la somme des heures réparties est inférieure au volume, quand le responsable enregistre, alors l'enregistrement est possible mais un avertissement indique l'écart en heures, et la matière apparaît au contrôle qualité.
- **PRE-CA-02** : Étant donné un enseignant avec 192 HETD de service dû et 200 HETD réparties, quand il consulte son service, alors le solde affiche « 8 HETD au-dessus du service » en texte.
- **PRE-CA-03** : Étant donné un CM de 12 h dans la fiche, quand le service est calculé avec coefficient 1,5, alors 18 HETD sont comptées pour l'enseignant concerné.
- **PRE-CA-04** : Étant donné une progression où la séance B dépend de A et A dépend de B, quand l'utilisateur enregistre, alors l'enregistrement est refusé avec le cycle affiché.
- **PRE-CA-05** : Étant donné une fiche avec champ obligatoire manquant, quand le responsable EDT tente de verrouiller le périmètre, alors le verrouillage est refusé et la liste cite chaque matière et chaque champ avec lien.
- **PRE-CA-06** : Étant donné une matière verrouillée, quand un enseignant tente de modifier un volume, alors le champ est en lecture seule et propose « Demander la réouverture ».
- **PRE-CA-07** : Étant donné une séance publiée puis réalisée (appel fait), quand l'avancement est recalculé, alors la séance passe à « réalisée » et les heures restantes baissent.
- **PRE-CA-08** : Étant donné un vacataire avec 6 séances réalisées, quand il ouvre sa déclaration, alors les 6 séances sont pré-remplies et seules les heures hors séance demandent un motif.
- **PRE-CA-09** : Étant donné un enseignant rattaché à deux départements, quand le chef du département B ouvre son service, alors il voit le total dans A et B mais ne peut modifier que les lignes de B.
- **PRE-CA-10** : Étant donné un module sans responsable, quand le responsable de formation ouvre le contrôle qualité, alors il y figure avec un lien vers la fiche.
- **PRE-CA-11** : Étant donné une maquette de l'année N dupliquée vers N+1, quand le chef compare les deux, alors seuls les écarts de volumes et coefficients apparaissent.
- **PRE-CA-12** : Étant donné une cellule de maquette éditée au clavier, quand un lecteur d'écran est actif, alors le nom de la colonne, de la ligne et la valeur sont annoncés.
- **PRE-CA-13** : Étant donné un retard de progression supérieur au seuil du département, quand l'avancement est calculé, alors l'enseignant et le responsable de formation reçoivent une notification avec l'écart en séances.
- **PRE-CA-14** : Étant donné une séance annulée non rattrapée, quand le service réalisé est calculé, alors les heures de cette séance ne sont pas comptées comme faites.

## Points ouverts

- **[Ouvert]** Écrans et rôles de Prévisio à confronter dès l'accès obtenu.
- **[Ouvert]** Coefficients HETD par type et statut, règle du co-enseignement, tolérance de dépassement.
- **[Ouvert]** Format d'export vers la paie des vacations (outil de l'établissement).
- **[Ouvert]** Seuil de retard de progression déclenchant l'alerte.
