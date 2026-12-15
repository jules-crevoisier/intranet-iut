# 09 - Administration et intégrations

## Objectif

Permettre à un établissement, une composante ou un département de paramétrer le produit sans coder : SSO universitaire, rôles, modules activés, vocabulaire, thème, règles métier, imports (migration depuis l'existant), connecteurs vers d'autres outils, conformité (RGPD, accessibilité), sauvegardes et facturation. Un nouveau département doit pouvoir être installé en moins d'une journée, à partir d'un gabarit par spécialité de BUT.

## Rôles et droits

| Fonction | Chef dép. | Resp. EDT | Resp. formation | Secrétariat | Direction IUT | Admin étab. | Admin plateforme |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gérer l'établissement et les composantes | - | - | - | - | L | C, M | C, M, S |
| Activer ou désactiver un module | - | - | - | - | L, V | C, M | C, M |
| Configurer le SSO | - | - | - | - | L | C, M | M (assistance, accord journalisé) |
| Gérer les rôles et gabarits de rôles | C, M (Dép.) | - | - | - | C, M (IUT) | C, M, S | - |
| Gérer les départements | M (le sien) | - | - | - | C, M | C, M, S | C, M |
| Paramétrer règles et vocabulaire | M (Dép.) | M (planning) | M (maquette) | M (scolarité) | M | C, M | - |
| Appliquer un gabarit de spécialité | C (Dép.) | - | - | - | C | C | C |
| Lancer un import | - | C (planning) | C (maquette) | C (inscrits, notes) | C | C, M | - |
| Gérer les connecteurs | - | M (planning) | - | M (scolarité) | L | C, M, S | - |
| Gérer les clés d'API | - | C (planning) | - | - | L | C, M, S | - |
| Consulter journal d'audit | L (Dép.) | - | - | L (scolarité) | L | L | L (technique) |
| Registre des traitements RGPD | L | - | - | L | L, M | C, M | L |
| Sauvegardes et restauration | - | - | - | - | L | C (demande) | C, M |
| Facturation et licences | - | - | - | - | L | L, M | C, M |
| Déclaration d'accessibilité | L | L | L | L | L, M | M | M |

L'administrateur de la plateforme n'accède jamais aux données métier d'un établissement sans accord explicite, limité dans le temps et journalisé, visible de l'administrateur d'établissement.

## Écrans

1. Tableau de bord d'administration
2. Établissement, composantes, départements
3. Modules et activation
4. Authentification (SSO)
5. Rôles et gabarits de rôles
6. Paramétrage : vocabulaire, thème, règles
7. Gabarits par spécialité de BUT
8. Assistant d'installation d'un département
9. Imports et migrations
10. Connecteurs
11. API et clés
12. Conformité : RGPD et accessibilité
13. Journal d'audit (vue administration)
14. Sauvegardes et exports de réversibilité
15. Facturation et licences
16. Santé du service

### 1. Tableau de bord d'administration

- **Contenu** : état des modules, comptes actifs, imports récents, connecteurs en erreur, échéances de conformité, alertes de sécurité, version du produit.
- **Actions** : accès rapide aux écrans.
- **États** : chargement, erreur partielle par bloc.

### 2. Établissement, composantes, départements

- **Contenu** : arbre établissement, composante (IUT), département ; pour chacun : nom, code, spécialité de BUT, responsables, site, adresse, logo, fuseau horaire, langue. Compteurs d'utilisateurs.
- **Actions** : créer ; modifier ; archiver ; transférer une personne ; dupliquer la configuration d'un département.
- **États** : suppression refusée si des données existent (archivage proposé).

### 3. Modules et activation

- **Contenu** : liste des modules (matériel, cours, prévisionnel, emploi du temps, salles, scolarité, administration) avec état, dépendances (le module emploi du temps nécessite le référentiel et le prévisionnel), niveau d'activation (établissement, composante, département).
- **Actions** : activer ; désactiver (avec avertissement listant ce qui devient inaccessible : liens, données conservées) ; programmer une activation.
- **Règles** : désactiver un module ne supprime aucune donnée ; les liens vers un module désactivé disparaissent sans casser les écrans.
- **États** : dépendance manquante (explication), activation en cours.

### 4. Authentification (SSO)

- **Contenu** : protocole (SAML 2 pour la fédération Renater, CAS, OIDC), métadonnées, correspondance des attributs (identifiant, nom, prénom, courriel, affiliation, groupes), règles d'attribution automatique de rôle (par attribut), accès de secours local, double authentification pour les rôles d'administration, durée de session.
- **Actions** : configurer ; tester la connexion avec un compte test ; prévisualiser l'attribution d'un utilisateur ; basculer en production avec confirmation.
- **États** : test réussi (attributs reçus affichés), test en échec (erreur technique lisible), certificat proche de l'expiration (alerte à 60 jours).

### 5. Rôles et gabarits

- **Contenu** : rôles du produit, gabarits d'attribution par département, matrice de droits en lecture (la matrice de chaque spécification), règles d'attribution automatique, délégations temporaires.
- **Actions** : créer un gabarit ; attribuer ; déléguer avec dates ; retirer.
- **États** : un rôle ne peut pas être supprimé s'il est attribué.

### 6. Paramétrage

- **Contenu** : vocabulaire (renommer « matière » en « ressource » par exemple, avec l'intitulé d'origine conservé en aide), thème (couleur d'accent parmi des choix conformes au contraste, logo), règles : créneaux horaires, durée de séance, calcul des notes, règles de validation, délais de contraintes, seuils d'absences, durées de conservation.
- **Actions** : modifier ; versionner ; prévisualiser ; restaurer une version.
- **Règle** : tout choix de couleur est refusé s'il fait passer un contraste sous les seuils (4,5:1 pour le texte, 3:1 pour les composants).
- **États** : paramètre invalide, version publiée utilisée (nouvelle version).

### 7. Gabarits par spécialité de BUT

- **Contenu** : bibliothèque de gabarits (maquette type, compétences et UE, parcours, créneaux, règles usuelles) pour les spécialités de BUT. Un gabarit est une configuration complète, versionnée.
- **Actions** : prévisualiser ; appliquer à un département ; personnaliser ; exporter un département en gabarit.
- **États** : gabarit obsolète (maquette nationale plus récente).

### 8. Assistant d'installation d'un département

- **Contenu** : 7 étapes : (1) créer le département, (2) choisir un gabarit, (3) connecter l'annuaire et le SSO, (4) importer personnes et groupes, (5) importer salles et matériel, (6) ouvrir l'année et le calendrier, (7) vérification finale. Barre d'avancement textuelle, chaque étape reprise ou sautée.
- **Actions** : avancer ; revenir ; reprendre plus tard ; vérifier.
- **États** : étape en échec avec correctif, tout terminé (« Le département est prêt »).

### 9. Imports et migrations

- **But** : basculer sans ressaisie.
- **Contenu** : sources prises en charge : maquettes, progressions (export de Prévisio ou fichiers), salles, enseignants, contraintes (tableur), inscrits, notes (ScoDoc, fichiers), documentation (BookStack), historique de prêts de matériel (Matos MMI), emploi du temps (Celcat, Hyperplanning, ADE, ICS). Pour chaque import : modèle de fichier téléchargeable, correspondance de colonnes, aperçu avec compteurs (créés, mis à jour, ignorés, en erreur), rapport.
- **Actions** : charger ; mapper ; prévisualiser ; exécuter ; annuler un import terminé dans un délai (retour arrière complet) ; planifier un import récurrent.
- **États** : erreurs ligne par ligne avec motif et correctif suggéré, import volumineux en tâche de fond avec notification, importation partielle interdite (tout ou rien) sauf option explicite.

### 10. Connecteurs

- **Contenu** : liste : Celcat, Hyperplanning, ADE, ICS, Prévisio, Pégase, Apogée, ScoDoc, Moodle, BookStack, annuaires LDAP. Pour chacun : direction (lecture, écriture, bidirectionnel), périmètre, fréquence, état de santé (Connecté, Dégradé, Hors service), dernier envoi, file d'attente, journal.
- **Actions** : configurer (identifiants stockés chiffrés) ; tester ; lancer manuellement ; relancer un échec ; suspendre ; consulter le journal ; mapper les identifiants externes.
- **États** : identifiants expirés (alerte), source indisponible (reprise automatique avec délais croissants), conflit de donnée (voir règle de priorité).

### 11. API et clés

- **Contenu** : documentation de l'API publique (lecture des plannings, groupes, salles, personnes selon droits), clés d'API avec portée (lecture planning, lecture annuaire), date d'expiration, dernier usage, quotas.
- **Actions** : créer (clé affichée une seule fois) ; révoquer ; régénérer.

### 12. Conformité

- **Contenu** : registre des traitements par module (finalité, base légale, catégories de données, durées de conservation, destinataires), analyse d'impact pour notes, absences, justificatifs, demandes d'accès et d'effacement avec compte à rebours (un mois), déclaration d'accessibilité (état de conformité RGAA, dérogations, contact, voie de recours), schéma pluriannuel.
- **Actions** : modifier le registre ; traiter une demande (exporter les données d'une personne, supprimer ce qui doit l'être) ; publier la déclaration.
- **États** : demande en retard (alerte).

### 13. Journal d'audit

- Voir 00. Ici : recherche transversale et export pour les audits.

### 14. Sauvegardes et réversibilité

- **Contenu** : sauvegardes par établissement (fréquence, rétention, dernière réussie), restauration testée (date du dernier test), export complet des données dans des formats ouverts (CSV, JSON, ICS, PDF, documents Markdown).
- **Actions** : lancer une sauvegarde ; demander une restauration ; exporter tout.
- **États** : sauvegarde en échec (alerte), export en cours.

### 15. Facturation et licences

- **Contenu** : offre, nombre de départements, d'utilisateurs actifs, modules, échéance, factures. Modèle **[Ouvert]**.
- **Actions** : consulter ; télécharger ; demander une modification.

### 16. Santé du service

- **Contenu** : disponibilité, incidents en cours, maintenances planifiées, indicateurs de performance pour les périodes critiques (rentrée, jurys).

## Champs

### Établissement, composante, département

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Nom | texte | O | |
| Code | texte | O | Unique, 2 à 20 caractères, minuscules, chiffres, tirets. |
| Niveau | énumération | O | Établissement, Composante, Département. |
| Parent | référence | O sauf établissement | |
| Spécialité de BUT | référence | O pour un département | |
| Fuseau horaire | texte | O | Valide. |
| Logo | fichier | N | PNG ou SVG, 1 Mo, texte alternatif. |
| Responsables | liste | O | Au moins un. |

### Configuration SSO

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Protocole | énumération | O | SAML 2, CAS, OIDC. |
| Métadonnées ou URL | texte ou fichier | O | Valide, joignable au test. |
| Correspondance d'attributs | liste de couples | O | Identifiant stable, courriel, nom, prénom obligatoires. |
| Règles d'attribution de rôle | liste (attribut, valeur, rôle, département) | N | Rôles existants. |
| Accès de secours | booléen | O | Défaut : non. |
| Double authentification administrateurs | booléen | O | Défaut : oui, non désactivable pour les administrateurs. |
| Durée de session | durée | O | 15 min à 12 h. |

### Import

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Source | énumération | O | Liste du point 9. |
| Fichier ou connexion | fichier ou référence | O | Type et taille conformes. |
| Correspondance de colonnes | liste | O | Colonnes obligatoires mappées. |
| Mode | énumération | O | Créer et mettre à jour, Créer seulement, Simulation. |
| Résultat | liste | O | Compteurs et erreurs. |

### Connecteur

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Type | énumération | O | |
| Direction | énumération | O | Lecture, Écriture, Bidirectionnel. |
| Périmètre | référence | O | Département ou établissement. |
| Identifiants | secret | O | Chiffrés, jamais réaffichés. |
| Fréquence | énumération | O | Manuelle, Horaire, Quotidienne, Hebdomadaire. |
| Règle de priorité en conflit | énumération | O | Source externe, Intranet, Manuelle. |

### Clé d'API

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Nom | texte | O | |
| Portée | liste | O | |
| Expiration | date | O | ≤ 1 an. |
| Quotas | entier | N | |

### Traitement (registre RGPD)

| Champ | Type | Obligatoire | Validation |
| --- | --- | --- | --- |
| Module | référence | O | |
| Finalité | texte | O | |
| Base légale | énumération | O | |
| Catégories de données | liste | O | |
| Durée de conservation | durée | O | |
| Destinataires | liste | O | |

## Parcours principaux

1. **Installer un département** : l'administrateur ouvre l'assistant, choisit le gabarit « MMI », connecte l'annuaire, importe groupes et salles, ouvre l'année, vérifie. Cible : moins d'une journée.
2. **Configurer le SSO** : coller les métadonnées, mapper les attributs, tester avec un compte test, vérifier l'attribution de rôle, passer en production.
3. **Activer un module** : l'administrateur d'établissement active le module Cours pour un département, la navigation se met à jour, les liens des séances apparaissent.
4. **Migrer depuis l'existant** : import de la maquette et progression, des enseignants et contraintes, de l'historique de prêts, de BookStack, avec rapports.
5. **Brancher Celcat pendant la transition** : le responsable EDT configure l'envoi des plannings publiés vers Celcat avec file d'attente et suivi.
6. **Traiter une demande RGPD** : demande d'une personne, export de ses données ou suppression conforme, trace.
7. **Révoquer une clé d'API** : fuite suspectée, révocation immédiate, nouvelle clé.
8. **Basculer en fin de contrat** : export complet, vérification, remise.

## Notifications

| Type | Destinataire | Déclencheur | Obligatoire |
| --- | --- | --- | --- |
| Import terminé ou échoué | Initiateur | Fin | Oui |
| Connecteur en erreur | Administrateurs concernés | 3 échecs successifs | Oui |
| Certificat SSO expirant | Admin établissement | 60, 30 et 7 jours | Oui |
| Clé d'API proche d'expiration | Créateur | 30 jours | Oui |
| Demande RGPD reçue | DPO, admin | Création | Oui |
| Sauvegarde en échec | Admin plateforme et établissement | Échec | Oui |
| Accès support accordé | Admin établissement | Octroi | Oui |
| Module activé ou désactivé | Utilisateurs concernés | Action | Non |

## Liens avec les autres modules

- **00 Socle** : SSO, rôles, activation des modules, audit.
- **01 Référentiel** : imports d'annuaires, inscriptions, calendrier ; règle de priorité des sources.
- **02 à 08** : chaque module déclare ses paramètres, ses imports, ses connecteurs ; le module Administration est le seul endroit où ils se configurent, avec des raccourcis depuis les écrans concernés pour les rôles autorisés.
- **06 Emploi du temps** : connecteurs d'export et d'import de plannings ; paramètres du solveur.
- **08 Scolarité** : connecteurs ScoDoc, Pégase, Apogée ; modèles de documents ; conservation.
- **03 Cours** : import BookStack, liaison Moodle.
- **02 Matériel** : import Matos MMI.

## Règles d'accessibilité spécifiques

- Les écrans d'administration respectent les mêmes exigences que le reste : pas d'exception « outil interne ».
- L'assistant d'installation annonce « Étape n sur 7 » et conserve son état ; chaque étape a un titre de page unique.
- Les rapports d'import sont des tableaux accessibles avec en-têtes ; les erreurs sont en texte.
- Le sélecteur de couleur d'accent affiche le ratio de contraste calculé en texte et refuse une valeur non conforme.
- Les journaux et rapports exportés sont en CSV avec en-têtes ou en PDF balisé.
- La déclaration d'accessibilité est accessible depuis le pied de page de chaque page, en un clic.

## Cas limites

- Import avec 10 000 lignes : traitement en tâche de fond, progression textuelle, pas de timeout.
- Import qui échoue à la ligne 8 000 : aucune modification appliquée, rapport complet, possibilité de corriger et rejouer.
- Retour arrière d'un import après usage des données : refusé avec liste des objets désormais utilisés.
- SSO modifié en production : bascule planifiée avec accès de secours temporaire, comptes rattachés par identifiant stable.
- Connecteur Celcat indisponible : file d'attente, relance avec délais croissants, alerte, aucune perte.
- Conflit entre source externe et saisie locale : règle de priorité appliquée, écart affiché.
- Deux administrateurs modifiant le même paramétrage : comparaison.
- Désactivation d'un module alors que des données sont en cours de saisie : brouillons conservés, avertissement.
- Gabarit appliqué à un département avec des données existantes : mode « fusionner » ou « annuler », jamais d'écrasement silencieux.
- Établissement qui quitte le service : export complet, période de grâce, suppression certifiée après délai, trace de la suppression.
- Hébergement par l'université (instance dédiée) : mêmes écrans, les écrans de facturation et de santé du service sont adaptés.

## Critères d'acceptation

- **ADM-CA-01** : Étant donné un nouveau département, quand l'administrateur suit l'assistant avec un gabarit, alors le département est utilisable (maquette, créneaux, rôles, calendrier) en moins d'une journée de travail sans ressaisie de la maquette.
- **ADM-CA-02** : Étant donné une configuration SAML complète, quand l'administrateur lance le test avec un compte de test, alors les attributs reçus et le rôle attribué sont affichés avant toute bascule en production.
- **ADM-CA-03** : Étant donné un module désactivé, quand un utilisateur ouvre une séance, alors les liens vers ce module sont absents et aucune erreur n'est affichée.
- **ADM-CA-04** : Étant donné un import avec 3 erreurs, quand il est exécuté en mode tout ou rien, alors aucune donnée n'est écrite et le rapport liste les 3 erreurs avec numéro de ligne.
- **ADM-CA-05** : Étant donné un import terminé depuis moins de 7 jours dont les données ne sont pas utilisées, quand l'administrateur annule l'import, alors toutes les données créées sont retirées et l'audit enregistre l'action.
- **ADM-CA-06** : Étant donné une couleur d'accent donnant un contraste de 3,8:1 contre le fond pour le texte, quand l'administrateur la choisit, alors elle est refusée avec le ratio indiqué.
- **ADM-CA-07** : Étant donné une clé d'API créée, quand l'administrateur ferme la fenêtre, alors la clé n'est plus jamais réaffichée et seules son empreinte et sa date de dernier usage restent visibles.
- **ADM-CA-08** : Étant donné un compte administrateur, quand il se connecte sans double authentification, alors l'accès à l'administration est refusé.
- **ADM-CA-09** : Étant donné une demande d'accès RGPD, quand elle est traitée, alors un export des données de la personne est généré dans un délai affiché et la demande est tracée.
- **ADM-CA-10** : Étant donné un connecteur Celcat en échec, quand 3 échecs consécutifs ont lieu, alors l'administrateur est notifié et la file d'attente conserve les envois sans perte.
- **ADM-CA-11** : Étant donné un accès support de l'administrateur de la plateforme, quand il est octroyé, alors l'administrateur d'établissement le voit avec durée et motif, et chaque action est dans le journal.
- **ADM-CA-12** : Étant donné une demande d'export complet, quand elle est terminée, alors l'archive contient les données dans des formats ouverts et un manifeste listant chaque fichier.
- **ADM-CA-13** : Étant donné un renommage de vocabulaire (« matière » en « ressource »), quand un utilisateur ouvre n'importe quel écran, alors le nouveau terme apparaît partout, y compris dans les notifications et exports.
- **ADM-CA-14** : Étant donné une sauvegarde quotidienne, quand la dernière a plus de 26 heures, alors une alerte est émise vers l'administrateur de plateforme.

## Points ouverts

- **[Ouvert]** Hébergement visé (mutualisé en France, université, les deux) et conséquences sur l'écran de facturation.
- **[Ouvert]** Modèle commercial (licence, abonnement, support) et structure juridique qui vend.
- **[Ouvert]** Licence du produit (propriétaire ou libre avec service) : impacte l'API publique et les connecteurs.
- **[Ouvert]** Propriété du code de cal-iut et droit de le réutiliser, à clarifier avant le lot 2.
- **[Ouvert]** Périmètre des connecteurs de la première version (ScoDoc et Pégase recommandés d'abord).
- **[Ouvert]** Déclaration d'accessibilité et audit externe avant la première vente.
