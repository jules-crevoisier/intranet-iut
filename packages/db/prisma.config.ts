import { defineConfig } from 'prisma/config';

// En local, les variables viennent de .env ; en production, de l'environnement du conteneur.
try {
  process.loadEnvFile('.env');
} catch {}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // `prisma generate` n'a pas besoin de base : l'URL n'est exigée que par migrate/db.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
