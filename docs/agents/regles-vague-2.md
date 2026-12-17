# Règles communes des agents de la vague 2

Plusieurs agents travaillent EN MÊME TEMPS dans apps/web. Pour ne pas se marcher dessus :

1. Lis d'abord CLAUDE.md, apps/web/README.md, apps/web/AGENTS.md (Next.js 16.5 : lis les guides de node_modules/next/dist/docs avant d'écrire, Cache Components activés : toute lecture de cookies, de la date ou de la base passe sous <Suspense>), packages/db/README.md et ta spécification dans docs/specs/.
2. Tu ne modifies QUE : apps/web/src/app/(app)/<ta-route>/** et apps/web/src/features/<ton-module>/** (et des tests dans ces dossiers). Rien d'autre : pas src/ui, pas src/shell, pas src/modules/registry.ts, pas src/server/context.ts, pas package.json, pas packages/db (schéma compris), pas services/. Si tu as besoin d'un changement ailleurs (composant partagé, champ de schéma, dépendance), contourne-le dans ton dossier et décris le besoin précis dans ton rapport final.
3. Aucune nouvelle dépendance (pas de pnpm add). Aucun commit git. Ne lance ni `next dev` ni `next build` (dossier .next partagé) : vérifie avec `pnpm --filter @nexus/web typecheck` (ne corrige que les erreurs de TES fichiers), `pnpm --filter @nexus/web lint`, et `pnpm --filter @nexus/web exec vitest run src/features/<ton-module>`.
4. Données réelles : la base Postgres locale tourne (port 5433) avec des données fictives. Composants serveur : `const ctx = await getContext()` puis `inTenant(ctx, tx => tx.modele.findMany({ where: { organizationId: ctx.organizationId, ... } }))` depuis "@/server/context". Écritures : Server Actions dans src/features/<module>/actions.ts, avec validation manuelle des entrées, contrôle du rôle (ctx.role / ctx.dbRole), écriture d'une ligne AuditLog pour les actions sensibles, puis revalidatePath.
5. Interface : uniquement les composants de "@/ui" (voir src/ui/index.ts et la page /design) et Tailwind avec les jetons existants. Respect strict des interdits de design et de l'accessibilité de CLAUDE.md. Libellés en français clair, codes toujours accompagnés de leur intitulé. Chaque page : PageHeader, titre unique, états vide, chargement (Skeleton) et erreur. Mobile traité.
6. Remplace le `<ModuleGate id=…/>` de ta page par la vraie page en gardant la garde de module.
7. Aucune donnée personnelle réelle.
8. Rapport final en français (250 mots max) : écrans livrés, actions serveur, tests, besoins hors de ton périmètre.
