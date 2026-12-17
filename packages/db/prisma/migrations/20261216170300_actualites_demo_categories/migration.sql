-- Catégories et mots-clés des annonces de démonstration (titres exacts du jeu de données fictif ; les annonces réelles ne sont pas touchées).
UPDATE "Announcement" SET "category" = 'PEDAGOGIE', "tags" = ARRAY['sae','rendus'] WHERE "title" = 'Rappel : rendu de la SAÉ du semestre 3' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
UPDATE "Announcement" SET "category" = 'ADMINISTRATIF', "tags" = ARRAY['informatique'] WHERE "title" = 'Maintenance de la messagerie le dimanche 20 décembre' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
UPDATE "Announcement" SET "category" = 'PEDAGOGIE', "tags" = ARRAY['jury','examens'] WHERE "title" = 'Dates des jurys de fin de semestre' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
UPDATE "Announcement" SET "category" = 'VIE_ETUDIANTE', "tags" = ARRAY['stage','entreprises'] WHERE "title" = 'Campagne de stages : ouverture des dépôts d’offres' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
UPDATE "Announcement" SET "category" = 'URGENT', "tags" = ARRAY['fermeture'] WHERE "title" = 'Fermeture de l’IUT pendant les vacances de fin d’année' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
UPDATE "Announcement" SET "category" = 'EVENEMENT', "tags" = ARRAY['portes-ouvertes','communication'] WHERE "title" = 'Journée portes ouvertes du samedi 6 février' AND "category" = 'GENERAL' AND cardinality("tags") = 0;
