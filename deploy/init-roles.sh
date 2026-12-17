#!/bin/sh
# Exécuté une seule fois à la création du volume Postgres.
# Rôle applicatif : non propriétaire des tables, donc soumis aux politiques RLS.
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<SQL
CREATE ROLE intranet_app LOGIN PASSWORD '${APP_DB_PASSWORD}' NOSUPERUSER NOBYPASSRLS;
SQL
