-- Row Level Security de la table UserPreference (même règle que les autres tables : voir prisma/rls.sql).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intranet_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."UserPreference" TO intranet_app';
  END IF;
  EXECUTE 'ALTER TABLE public."UserPreference" ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS tenant_isolation ON public."UserPreference"';
  EXECUTE $p$CREATE POLICY tenant_isolation ON public."UserPreference"
    USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))
    WITH CHECK ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))$p$;
END
$$;
