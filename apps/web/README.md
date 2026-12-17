# apps/web

Application Next.js (App Router, TypeScript strict, Tailwind CSS v4, React Aria Components) de l'intranet modulaire. Projet pnpm autonome pour l'instant.

## Commandes

| Commande | Rôle |
| --- | --- |
| `pnpm install` | Installe les dépendances |
| `pnpm dev` | Serveur de développement (http://localhost:3000) |
| `pnpm lint` | ESLint (Next, jsx-a11y) |
| `pnpm typecheck` | Vérification TypeScript |
| `pnpm test` | Vitest, dont un test axe par composant |
| `pnpm build` puis `pnpm test:e2e` | Test de fumée Playwright (390 px et 1440 px, console, débordement, axe, captures dans `captures/`) |

Le test e2e sert l'application construite (`next start`, port 3100). Si le Chromium attendu par Playwright n'est pas installé, `pnpm exec playwright install chromium`, ou pointer `PW_CHROMIUM_PATH` vers un Chromium existant.

## Organisation

- `src/ui` : design system (jetons dans `src/app/globals.css`, composants, barrel `@/ui`). Page de démonstration : `/design`.
- `src/shell` : coquille (barre latérale, barre supérieure, palette Ctrl+K, notifications, profil, rôle de démonstration, tableaux de bord).
- `src/modules/registry.ts` : registre des modules. `guard.ts` : 404 si module désactivé.
- `src/mocks` : données fictives. `src/lib` : thème, rôle (localStorage), magasin local.
- `src/app/(app)` : pages dans la coquille ; `src/app/connexion` : connexion de démonstration (SSO simulé).

## Ajouter un module

1. Ajouter une entrée dans `modules` (`src/modules/registry.ts`) : `id` (ajouter aussi à `ModuleId`), `label`, `route`, `icon`, `roles`, `enabled`, texte de l'état vide.
2. Créer `src/app/(app)/<route>/page.tsx` : `export const metadata = { title: "…" }`, appeler `assertModuleEnabled("<id>")`, rendre la page (par défaut `<ModuleGate id="<id>" />`, à remplacer).
3. La navigation, la palette de commandes et le contrôle d'accès par rôle suivent le registre. `enabled: false` retire le module de la navigation et la route répond 404.

## Conventions

- Français partout ; données fictives uniquement.
- Une page = un seul `<h1>` (`PageHeader`) et un titre unique via `metadata`.
- Primitives interactives : composants de `@/ui` (React Aria). Pas de `div` cliquable.
- L'état n'est jamais porté par la couleur seule (`StatusBadge` : texte et icône). Action destructrice : `ConfirmDialog`. Cibles 44 px sur mobile.
- Next.js 16 avec Cache Components : une lecture de la date du jour doit être sous `<Suspense>` (voir `DatePicker`).
- Thème : `prefers-color-scheme` par défaut, bascule manuelle via `data-theme` sur `<html>`.
