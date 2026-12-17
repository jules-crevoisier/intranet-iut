# Règles des agents de la vague 5 (vérification dans le navigateur et corrections)

Un serveur de développement Next tourne DÉJÀ sur http://localhost:3100 (rechargement à chaud) : ne lance ni `next dev`, ni `next build`, ni `next start`. Le service de calcul tourne sur http://localhost:8100. La base locale est ensemencée (données fictives).

Rôle de démonstration : cookie `nexus-role` = etudiant | enseignant | responsable-edt | responsable-formation | chef-departement | gestionnaire | secretariat | direction | administrateur (et localStorage `iut-role` avec la même valeur pour l'interface client).

Outil : Playwright (déjà installé dans apps/web) via un script Node jetable dans ton dossier de travail temporaire (pas dans le dépôt). Chromium : `C:/Users/srko/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe` (ou une autre version présente dans ce dossier). axe-core est installé dans apps/web (injecte node_modules/axe-core/axe.min.js).

Pour chaque page de ton périmètre et chaque rôle concerné, en 1440 px et en 390 px :
- la page charge sans erreur serveur ni erreur console, sans débordement horizontal ;
- zéro violation axe (wcag2a, wcag2aa, wcag21aa, wcag22aa) ;
- les parcours principaux fonctionnent réellement (remplir et envoyer les formulaires, valider, refuser, annuler), au clavier pour au moins un parcours ;
- capture d'écran et relecture visuelle critique : alignements, chevauchements, textes tronqués, hiérarchie, espacements, états vides. Respect strict des interdits de design de CLAUDE.md.
Corrige toi-même chaque défaut trouvé, dans ton périmètre uniquement (apps/web/src/features/<module> et apps/web/src/app/(app)/<route>), puis revérifie. Un défaut hors périmètre (src/ui, src/shell, schéma) : décris-le précisément dans ton rapport sans le corriger.
Les écritures que tu fais en base pendant les tests sont acceptables (données fictives), mais ne supprime pas de données du seed en masse.
Pas de commit, pas de dépendance. À la fin : `pnpm --filter @nexus/web typecheck`, `pnpm --filter @nexus/web lint`, vitest de ton module.
Aucune capture ne doit contenir de donnée personnelle réelle (le seed est fictif, c'est bon).
Rapport final en français, 250 mots maximum : pages et rôles vérifiés, défauts trouvés et corrigés, défauts restants hors périmètre, parcours testés.
