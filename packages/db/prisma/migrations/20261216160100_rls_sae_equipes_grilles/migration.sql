-- Row Level Security des tables de SAÉ (même règle que les autres tables : voir prisma/rls.sql).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ProjectTeam', 'ProjectTeamMember', 'GradingCriterion', 'TeamCriterionScore']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'intranet_app') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO intranet_app', t);
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON public.%I
      USING ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))
      WITH CHECK ("organizationId" = NULLIF(current_setting('app.organization_id', true), ''))$p$, t);
  END LOOP;
END
$$;
