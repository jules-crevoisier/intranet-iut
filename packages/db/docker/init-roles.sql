-- Exécuté une seule fois à la création du volume (développement local uniquement).
-- Rôle applicatif : non propriétaire des tables, donc soumis aux politiques RLS.
-- En production, créer ce rôle avec un mot de passe fort géré hors du dépôt.
CREATE ROLE intranet_app LOGIN PASSWORD 'intranet_app' NOSUPERUSER NOBYPASSRLS;
