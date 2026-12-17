# Service de génération d'emploi du temps

Service Python (FastAPI, Pydantic v2, OR-Tools CP-SAT) qui génère, vérifie, explique et replanifie un emploi du temps d'IUT. Il est générique : grille horaire, calendrier, ressources, séances et règles viennent entièrement des données d'entrée. Aucune constante propre à un établissement ou à une année. Les données de test sont fictives.

Repris de l'esprit du moteur de cal-iut (jour/créneau de début, non-chevauchement par intervalles, minimisation de trous et de journées longues, paliers lexicographiques, décomposition par promotion), réécrit de façon générique.

## Architecture

| Module (`src/solveur_edt/`) | Rôle |
| --- | --- |
| `modeles.py` | Tous les modèles Pydantic : instance, contraintes (union discriminée par `type`), solution, rapports |
| `contexte.py` | Index de temps (jour global, dates), hiérarchie des groupes, salles compatibles. Sans OR-Tools |
| `domaines.py` | Règles « positionnelles » (indisponibilités, fenêtres, alternance...) transformées en positions interdites. Sans OR-Tools |
| `modele_cpsat.py` | Construction du modèle CP-SAT (mode normal élagué, mode explication avec hypothèses) |
| `resolution.py` | Pondéré / lexicographique, décomposition par promotion, seconde passe des salles |
| `salles.py` | Seconde passe : affectation des salles à horaires fixés |
| `verification.py` | Vérificateur indépendant (aucun OR-Tools, ne réutilise pas le modèle) |
| `explication.py` | Ensemble minimal de règles en conflit (domaines, puis hypothèses CP-SAT) |
| `replanification.py` | Replanification à perturbation minimale |
| `impact.py` | Estimation d'impact d'une contrainte candidate |
| `generateur.py` | Instances fictives (petite, moyenne, grande) |
| `api.py` | API FastAPI |

Représentation : pour chaque séance, un booléen par jour possible (un seul vrai), un entier « créneau de début » et un début absolu. Le non-chevauchement utilise des intervalles (`NoOverlap`) par enseignant, par salle et par groupe. Pour les groupes, seuls les groupes feuilles portant des séances reçoivent un `NoOverlap` : il contient les séances du groupe et de ses ancêtres, ce qui couvre tous les couples parent/enfant sans lier deux groupes frères.

### Paramètres CP-SAT
`linearization_level = 0` et `cp_model_probing_level = 0` par défaut : essai sur l'instance moyenne, première solution en 1,6 s contre 10 s avec les réglages par défaut. Surchargeables via `options.parametres_cpsat`.

## Format d'entrée

`Instance` (voir `exemples/minimal.json`, validé par un test) :

- `grille` : `jours` (libellés, l'indice est la position), `creneaux` (`id`, `debut`, `fin`), `coupures` (indice c : aucune séance à cheval entre c et c+1, ex. pause déjeuner).
- `calendrier` : `semaines` (`numero`, `lundi`), `jours_fermes` (dates).
- `enseignants`, `groupes` (`parent` : promotion > TD > TP, `effectif`), `salles` (`capacite`, `type`, `equipements`, `accessible`).
- `seances` : `matiere`, `type`, `duree` (en créneaux consécutifs), `groupes`, `enseignants`, `progression` (`suite`, `rang`), `numero` (TD n précède TP n), `apres`, `fenetre` (dates), `fixe` (position imposée), `synchro` (clé de synchronisation), `salle` (type, capacité minimale, équipements, accessibilité, salles autorisées, `sans_salle`).
- `contraintes` : liste décrite en données. Champs communs : `id`, `libelle`, `severite` (`dure` ou `souple`), `poids`, `palier`, `actif`.
- `options` : `mode` (`pondere` ou `lexicographique`), `temps_max_s` (120 s par défaut, valeur recommandée), `graine`, `workers` (1 = reproductible, 0 = automatique selon la machine), `decomposition` (`auto`, `aucune`, `par_promotion`), `salles` (`dans_le_modele`, `seconde_passe`, `auto`).

Une position est `(semaine, jour, creneau)`. Une `Plage` désigne un ensemble de cases (`semaines`, `jours`, `creneaux`, ou `dates`) ; `None` signifie « tous ».

### Types de contraintes

| `type` | Nature | Rôle |
| --- | --- | --- |
| `indisponibilite`, `liste_blanche` | dure ou souple | Enseignant, groupe ou salle ; souple = pénalité par séance concernée (sauf salle : dure seulement) |
| `plafond_hebdo`, `plafond_journalier` | dure ou souple | Créneaux max par ressource ; souple = pénalité sur le dépassement |
| `non_chevauchement` | dure | Toujours actif pour enseignant, groupe, salle ; l'entrée permet de restreindre les ressources |
| `evaluation_apres_contenu` | dure | Une évaluation suit tout le contenu de sa matière pour les groupes concernés |
| `fenetre_dates`, `evenement_fixe`, `jour_reserve`, `alternance` | dure | Fenêtres de dates, séance imposée, jours réservés (avec types admis), semaines école/entreprise par groupe |
| `trous`, `journee_longue` | souple ou dure | Créneaux vides entre séances, amplitude de la journée |
| `creneaux_defavorables` | souple | Premier/dernier créneau ou liste de créneaux |
| `td_avant_tp` | souple ou dure | TD n avant TP n (même matière, groupes liés) |
| `synchronisation` | souple ou dure | Séances d'une même clé `synchro` au même moment |
| `etalement` | souple | Répartition régulière d'une série sur les semaines |
| `equite_defavorables` | souple | Réduit l'écart (max − min, en pourcent) de part de créneaux défavorables entre enseignants ou groupes |

Toujours appliqués, portés par les séances : `progression` (ordre des rangs d'une suite), `apres`, `fixe`, `fenetre`, durée dans la journée, jours fermés, compatibilité de salle.

Un groupe lié (parent, enfant) à une ressource visée est concerné : une indisponibilité de `P1` touche les séances de `P1` et de tous ses sous-groupes.

## Résolution

- Pondéré : une somme pondérée de tous les critères. Lexicographique : un palier après l'autre, chaque optimum devient une borne du suivant.
- Salles : dans le modèle (`dans_le_modele`), ou seconde passe (`seconde_passe`) : horaires d'abord, puis affectation séance/salle par un petit modèle ; si elle échoue, nouveau calcul avec les salles dans le modèle. `auto` : seconde passe au-delà de 250 séances.
- Décomposition : `par_promotion` calcule un bloc par promotion (les promotions reliées par une séance forment un bloc), du plus gros au plus petit ; les occupations d'enseignants et de salles des blocs déjà calculés sont des indisponibilités pour les suivants, et les charges hebdomadaires comptent. `auto` s'active au-delà de 400 séances.
- Deux phases : (1) faisabilité sans objectif, recherche gloutonne à stratégie fixe (séances prises par rang de progression, chacune à sa première position possible) sur au plus 40 % du temps, puis recherche par défaut de CP-SAT sur le temps restant si elle n'aboutit pas ; (2) optimisation avec la solution de la phase 1 en indice, sur le temps restant. La première solution conforme est donc toujours conservée : si la phase 2 n'améliore rien, c'est elle qui est renvoyée (`stats.paliers[0]`, palier `faisabilite`, donne son temps).
- Statuts : `optimal`, `realisable` (solution conforme, non prouvée optimale), `infaisable` (preuve), `temps_ecoule` (temps épuisé sans solution et sans preuve d'infaisabilité : relancer avec une limite plus longue ou assouplir une règle ; le `message` le dit), `erreur`. `inconnu` n'est plus produit (conservé pour compatibilité).
- Relaxation des salles en seconde passe : pour chaque ensemble de salles compatibles R, les séances dont toutes les salles possibles sont dans R ne dépassent jamais |R| simultanément (condition de Hall ; un seul NoOverlap quand |R| = 1). Sans elle, les horaires trouvés laissaient trop souvent la seconde passe sans affectation, d'où un second calcul complet.
- Reproductibilité : même instance, même `graine`, `workers = 1` et problème résolu avant la limite de temps donnent la même solution. Plusieurs workers : résultat non reproductible.

## Vérification

`verification.verifier(instance, solution)` recompte chaque règle dure (placement, grille, jours fermés, non-chevauchement, salles, progression, chaque contrainte) et chaque critère souple, puis renvoie : règles vérifiées (éléments contrôlés, violations), violations détaillées, critères avec pénalité, indicateurs (taux de placement, trous, amplitudes, charge hebdomadaire maximale, créneaux extrêmes, salles utilisées). Le calcul renvoie ses `criteres` issus de ce vérificateur ; ils coïncident avec l'objectif du solveur (testé). Une seule dépendance partagée : `etalement` réutilise `domaines` pour connaître les semaines possibles.

## Explication d'infaisabilité

`POST /explain` : (1) contrôle des domaines sans solveur (séance sans position, sans salle) avec le plus petit ensemble de règles responsables ; (2) hypothèses CP-SAT sur toutes les règles dures (un seul worker), noyau puis réduction par suppression jusqu'à un ensemble minimal (`minimal: true`). Le message est en français. Au-delà de 40 règles dans le noyau ou à court de temps, l'ensemble est valide mais pas forcément minimal.

## Replanification et impact

- `replanifier` : retire/ajoute des séances, ajoute ou désactive des contraintes, impose des positions, fige les séances avant une date. Palier 1 : séances déplacées (puis changements de salle) ; palier 2 : qualité. Renvoie la liste des changements (`deplacee`, `ajoutee`, `retiree`, `salle_changee`). En cas d'échec : explication.
- `estimer_impact` : positions (séance, début) retirées et part du total, séances touchées, séances sans option, séances de la solution actuelle qui violeraient la contrainte, faisabilité rapide (résolution de faisabilité avec la solution en indice, durée bornée). Pour une contrainte non positionnelle (plafond, trous), les positions retirées sont nulles et l'effet se lit dans la faisabilité et les violations.

## API

| Route | Rôle |
| --- | --- |
| `GET /health` | Santé et jobs en cours |
| `POST /jobs` | Lance un calcul asynchrone (202, `id`) |
| `GET /jobs/{id}` | État (`en_attente`, `en_cours`, `termine`, `echec`) et résultat |
| `POST /verify` | Rapport de vérification |
| `POST /explain` | Explication d'infaisabilité |
| `POST /replan` | Replanification |
| `POST /impact` | Impact d'une contrainte candidate |

Schéma : `/openapi.json`, documentation interactive : `/docs`. Clé optionnelle : si `SOLVEUR_API_KEY` est définie, l'en-tête `X-Solveur-Cle` est exigé (sauf `/health`). `SOLVEUR_JOBS_PARALLELES` (2 par défaut) borne les calculs simultanés. Les jobs sont gardés en mémoire (200 derniers) : l'application appelante doit enregistrer les résultats.

## Commandes

```
cd services/solver
uv sync
uv run pytest -m "not lent"        # environ 1 min
uv run pytest -m lent -s           # grande instance (environ 95 s) et instances de 500 séances (environ 70 s)
uv run uvicorn solveur_edt.api:app --app-dir src --port 8100
```

Sans uv : `python -m venv .venv`, puis `pip install -e . pytest httpx`. Un `Dockerfile` est fourni (non construit lors de l'écriture).

## Mesures (machine de développement, 16 cœurs logiques, 1 worker)

| Instance | Séances | Réglage | Résultat |
| --- | --- | --- | --- |
| Petite | 45 | pondéré, tous critères | optimal en 1,3 s ; faisabilité seule 0,2 s |
| Moyenne | 125 | pondéré, 30 s | solution conforme à 30 s, non prouvée optimale ; faisabilité seule 1,6 s |
| Moyenne | 125 | lexicographique, 30 s | solution conforme en 26 s |
| Grande (3 promotions) | 630 | décomposition, 90 s | solution conforme en 94 s ; sans décomposition : aucune solution en 90 s |
| Semestre de BUT construit par l'application web (instance réelle MMI S1) | 499 | pondéré, 1 worker, limite 60 s, salles en seconde passe | avant : aucune solution à 66 s (108 s avec 6 min) ; après : première solution à 3,6 s, optimal en 10 s |
| Idem, instance fictive `instance_mmi_s1` (test lent) | 499 | idem, sans critère souple | première solution à 3,9 s, optimal en 10,8 s |
| Idem, avec trous et créneaux défavorables | 499 | idem, limite 60 s | première solution à environ 10 s, amélioration jusqu'à la limite (objectif 432) |
| Vérification | 125 | | 11 ms |
| Replanification (moyenne) | 125 | | 2 s |
| Impact (moyenne) | 125 | | 0,7 s |
| Explication (conflit de deux séances imposées) | 45 | | 0,4 s, ensemble minimal de 3 règles |

## Limites connues

- Pas de choix d'enseignant parmi plusieurs (les enseignants d'une séance sont imposés) ni de séance découpée sur plusieurs jours.
- Décomposition : les critères qui traversent les promotions (trous d'un enseignant partagé, équité, ordre entre séances de blocs différents) ne sont pas optimisés globalement, et un bloc tardif peut manquer de place (message explicite).
- Sans décomposition, la première solution arrive vite tant que l'instance laisse de la place (charge des groupes sous 30 % des créneaux, cas des semestres de BUT) ; sur une instance très serrée, la recherche gloutonne échoue et seule la recherche par défaut prend le relais (plusieurs minutes possibles, statut `temps_ecoule` sinon). La relaxation des salles reste une condition nécessaire : la seconde passe peut encore échouer, auquel cas le calcul est refait avec les salles dans le modèle.
- L'explication par hypothèses est limitée aux règles dures et à un seul worker ; sur de grandes instances, prévoir plusieurs minutes ou un résultat non minimal.
- Une indisponibilité ou liste blanche de salle ne peut pas être souple.
- Le temps limite rend les résultats non reproductibles s'il est atteint.
- Aucune persistance : les jobs sont en mémoire.
