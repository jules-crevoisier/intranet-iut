-- Les annonces existantes n'ont aucun mot-clé : liste vide plutôt que NULL.
UPDATE "Announcement" SET "tags" = ARRAY[]::TEXT[] WHERE "tags" IS NULL;
