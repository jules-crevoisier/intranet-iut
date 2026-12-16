# Nexus (nom de code)

Intranet modulaire pour départements d'IUT et d'université : réservation de matériel, cours, prévisionnel des enseignements, emploi du temps généré, scolarité. Une seule application, une seule connexion, des modules activables par établissement.

Document produit : https://claude.ai/artifact/MVegGsJYZSWqtd72R4XmBP

## Organisation

| Dossier | Rôle |
| --- | --- |
| `apps/web` | Application Next.js (interface, API, design system dans `src/ui`) |
| `packages/db` | Schéma Prisma PostgreSQL multi-tenant, migrations, données de démonstration fictives |
| `services/solver` | Service Python de génération d'emploi du temps (OR-Tools CP-SAT), repris de cal-iut |
| `docs` | Spécifications fonctionnelles par module |

## Lancer en local

Prérequis : Node 24 et pnpm 10, Docker, Python 3.13 avec uv.

```
pnpm install
pnpm db:up                       # Postgres sur le port 5433
cp packages/db/.env.example packages/db/.env
pnpm --filter @nexus/db exec prisma migrate deploy
pnpm db:seed                     # données de démonstration fictives
cp apps/web/.env.example apps/web/.env.local
cd services/solver && uv sync && uv run uvicorn solveur_edt.api:app --app-dir src --port 8100
pnpm dev                         # http://localhost:3000 (autre terminal)
```

Le rôle de démonstration se choisit en haut à droite (9 rôles, des étudiants à l'administrateur). La connexion SSO réelle n'est pas encore branchée.

## Vérifications

`pnpm typecheck`, `pnpm lint`, `pnpm test` (tests unitaires), `pnpm --filter @nexus/web exec playwright test` (bout en bout avec axe), `cd services/solver && uv run pytest -m "not lent"`.

## Suivi

Les points ouverts et le reste à faire par module sont dans `docs/agents/a-integrer.md` ; les décisions métier à confirmer sont marquées « [Ouvert] » dans `docs/specs`.
