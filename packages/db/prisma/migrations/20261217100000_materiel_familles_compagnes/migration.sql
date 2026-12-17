-- Accessoires qui ne s'empruntent qu'avec un appareil d'une autre famille (une batterie avec une caméra).
ALTER TABLE "EquipmentCategory" ADD COLUMN "companionCategoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Données de démonstration déjà en place : la famille « Accessoires » s'emprunte avec les caméras, les micros et l'éclairage.
UPDATE "EquipmentCategory" a
SET "companionCategoryIds" = ARRAY(
  SELECT c."id" FROM "EquipmentCategory" c
  WHERE c."organizationId" = a."organizationId" AND c."name" IN ('Caméras', 'Micros et enregistreurs', 'Éclairage')
  ORDER BY c."name"
)
WHERE a."name" = 'Accessoires';
