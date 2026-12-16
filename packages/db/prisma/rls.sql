-- Row Level Security par organizationId (tenant = établissement).
--
-- USAGE
--   Chaque requête applicative doit, dans la MÊME transaction, fixer le tenant :
--       BEGIN;
--       SELECT set_config('app.organization_id', '<id établissement>', true);  -- équivaut à SET LOCAL
--       ... requêtes ...
--       COMMIT;
--   (`SET app.organization_id = '...'` fonctionne aussi mais vaut pour toute la session : à éviter avec un
--   pool de connexions. Utiliser withOrganization() de @intranet/db, qui fait set_config(..., true).)
--   Sans valeur, current_setting vaut NULL : AUCUNE ligne n'est visible ni écrivable (échec fermé).
--
--   Le rôle applicatif `intranet_app` n'est pas propriétaire des tables : il est soumis aux politiques.
--   Le propriétaire (migrations, seed) et les superutilisateurs contournent la RLS : ne jamais les
--   utiliser dans apps/web. FORCE ROW LEVEL SECURITY n'est volontairement pas activé afin que
--   le propriétaire puisse migrer et alimenter la base.
--
-- Ce fichier est idempotent : le rejouer après chaque migration qui ajoute une table
-- (`pnpm db:rls`). Il équipe automatiquement toute table portant une colonne "organizationId".
-- Une copie figure dans chaque migration *_rls (init, puis une par vague de nouvelles tables : consolidation) ; garder le fichier et la dernière copie alignés.

DO $$
DECLARE
  t record;
BEGIN
  -- Droits du rôle applicatif (s'il existe : créé par docker/init-roles.sql en local).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intranet_app') THEN
    EXECUTE format('GRANT USAGE ON SCHEMA public TO intranet_app');
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO intranet_app');
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO intranet_app');
    IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
      EXECUTE 'REVOKE ALL ON TABLE public._prisma_migrations FROM intranet_app';
    END IF;
  END IF;

  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables tb
      ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public' AND c.column_name = 'organizationId'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', t.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_select ON public.%I', t.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_insert ON public.%I', t.table_name);
    IF t.table_name = 'AuditLog' THEN
      -- Journal en ajout seul : lecture et insertion du tenant, jamais de modification ni de suppression.
      EXECUTE format($p$CREATE POLICY tenant_select ON public.%I FOR SELECT
        USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))$p$, t.table_name);
      EXECUTE format($p$CREATE POLICY tenant_insert ON public.%I FOR INSERT
        WITH CHECK ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))$p$, t.table_name);
    ELSE
      EXECUTE format($p$CREATE POLICY tenant_isolation ON public.%I
        USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))
        WITH CHECK ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))$p$, t.table_name);
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intranet_app') THEN
    EXECUTE 'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public."AuditLog" FROM intranet_app';
  END IF;
END
$$;
