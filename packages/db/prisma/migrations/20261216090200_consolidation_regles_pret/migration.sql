-- Règles de prêt : unité de réservation et plafond par type ; notification de décision des réservations de salle.
-- CreateEnum
CREATE TYPE "LoanBookingUnit" AS ENUM ('DEMI_JOURNEE', 'CRENEAU', 'LIBRE');

-- AlterTable
ALTER TABLE "LoanRule" ADD COLUMN     "bookingUnit" "LoanBookingUnit" NOT NULL DEFAULT 'LIBRE',
ADD COLUMN     "maxItemsPerType" INTEGER;

-- AlterTable
ALTER TABLE "RoomBooking" ADD COLUMN     "decisionNotifiedAt" TIMESTAMPTZ(3);

