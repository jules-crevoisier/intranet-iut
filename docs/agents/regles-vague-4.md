# Règles des agents de la vague 4 (adaptation au schéma consolidé)

Mêmes règles que docs/agents/regles-vague-2.md (périmètre : apps/web/src/app/(app)/<ta-route>/** et apps/web/src/features/<ton-module>/** seulement ; pas de commit, pas de dépendance, pas de next dev ni next build ; packages/db est FIGÉ, ne le modifie pas).

Le schéma vient d'être consolidé (packages/db/prisma/schema.prisma, lis-le) et la base locale est réensemencée (séances à venir décembre 2026 – janvier 2027, comptes de démonstration pour chaque rôle). La correspondance « ancien contournement → nouveau champ » est dans docs/agents/a-integrer.md, section « Schéma consolidé ». De nouveaux rôles d'interface existent (secretariat, responsable-formation, chef-departement, direction : voir src/modules/registry.ts et src/server/context.ts).

Pour ton module :
1. Remplace TOUS les contournements (OrganizationSetting détourné, préfixes dans des motifs, codes en commentaire) par les vrais champs et modèles. Supprime le code mort.
2. Tiens compte des nouveaux rôles (chef de département, secrétariat, responsable de formation, direction) là où la spec les prévoit, au lieu de les remplacer par administrateur ou gestionnaire.
3. Liens croisés harmonisés : séance → cours `/cours/seance/<sessionId>` ; séance → matériel `/materiel/emprunter?besoin=<needId>` (CourseEquipmentNeed) ; salle `/salles/<roomId>` ; matière `/previsionnel/matieres/<courseId>` (adapte au chemin réel si ton module le définit autrement, et indique-le dans ton rapport). Ton module doit aussi lire les paramètres d'URL entrants qui le concernent.
4. Vérifie : `pnpm --filter @nexus/web typecheck` (zéro erreur dans tes fichiers), `pnpm --filter @nexus/web lint`, `pnpm --filter @nexus/web exec vitest run src/features/<ton-module>`. Si possible, exécute tes lectures principales contre la base locale avec un petit script tsx jetable (supprimé ensuite) pour vérifier qu'elles renvoient des données.
5. Rapport final en français, 200 mots maximum : ce qui a changé, liens exposés et lus, ce qui reste.
