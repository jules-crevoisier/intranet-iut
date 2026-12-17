-- Les lignes existantes ont NULL : une liste vide est la valeur attendue (pas de ciblage par groupe).
UPDATE "Announcement" SET "groupIds" = ARRAY[]::TEXT[] WHERE "groupIds" IS NULL;
