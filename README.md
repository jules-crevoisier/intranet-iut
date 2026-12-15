# intranet-iut (nom de travail)

Intranet modulaire pour départements d'IUT et d'université : réservation de matériel, cours, prévisionnel des enseignements, emploi du temps généré, scolarité. Une seule application, une seule connexion, des modules activables par établissement.

Document produit : https://claude.ai/artifact/MVegGsJYZSWqtd72R4XmBP

## Organisation

| Dossier | Rôle |
| --- | --- |
| `apps/web` | Application Next.js (interface, API, design system dans `src/ui`) |
| `packages/db` | Schéma Prisma PostgreSQL multi-tenant, migrations, données de démonstration fictives |
| `services/solver` | Service Python de génération d'emploi du temps (OR-Tools CP-SAT), repris de cal-iut |
| `docs` | Spécifications fonctionnelles par module |
