-- CreateEnum
CREATE TYPE "ConstraintScope" AS ENUM ('TOUTES_MATIERES', 'MATIERE', 'TYPE_SEANCE', 'GROUPE');

-- CreateEnum
CREATE TYPE "ReductionKind" AS ENUM ('RESPONSABILITE_PEDAGOGIQUE', 'RECHERCHE', 'MANDAT', 'PROJET', 'AUTRE');

-- CreateEnum
CREATE TYPE "CourseSpaceStatus" AS ENUM ('A_VENIR', 'ACTIVE', 'ARCHIVEE');

-- CreateEnum
CREATE TYPE "LoanProjectKind" AS ENUM ('COURS', 'SAE', 'PERSO', 'ASSO');

-- CreateEnum
CREATE TYPE "AbsenceKind" AS ENUM ('ABSENCE', 'RETARD');

-- CreateEnum
CREATE TYPE "JustificationCategory" AS ENUM ('SANTE', 'FAMILIAL', 'TRANSPORT', 'CONVOCATION', 'PROFESSIONNEL', 'AUTRE');

-- CreateEnum
CREATE TYPE "MakeUpStatus" AS ENUM ('DEMANDE', 'ACCEPTE', 'REFUSE');

-- CreateEnum
CREATE TYPE "AccommodationKind" AS ENUM ('TIERS_TEMPS', 'PRENEUR_NOTES', 'SALLE_ISOLEE', 'AMENAGEMENT_HORAIRE', 'AUTRE');

-- CreateEnum
CREATE TYPE "RoomBlockKind" AS ENUM ('TRAVAUX', 'MAINTENANCE', 'EVENEMENT', 'AUTRE');

-- CreateEnum
CREATE TYPE "BookingMode" AS ENUM ('AUTOMATIQUE', 'MANUELLE', 'INTERDITE');

-- CreateEnum
CREATE TYPE "IcsFeedKind" AS ENUM ('PERSONNE', 'GROUPE', 'SALLE', 'DEPARTEMENT');

-- CreateEnum
CREATE TYPE "IntegrationKind" AS ENUM ('SSO', 'SOLVEUR', 'SCOLARITE', 'STOCKAGE', 'MESSAGERIE', 'CALENDRIER', 'AUTRE');

-- CreateEnum
CREATE TYPE "IntegrationStatus" AS ENUM ('INACTIF', 'ACTIF', 'EN_ERREUR');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ConstraintStatus" ADD VALUE 'TRANSMISE';
ALTER TYPE "ConstraintStatus" ADD VALUE 'PARTIELLE';

-- AlterEnum : VALIDE devient VALIDEE (les fiches existantes sont conservées)
ALTER TYPE "CourseStatus" RENAME VALUE 'VALIDE' TO 'VALIDEE';
ALTER TYPE "CourseStatus" ADD VALUE 'A_VALIDER';
ALTER TYPE "CourseStatus" ADD VALUE 'VERROUILLEE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DecisionOutcome" ADD VALUE 'TRANSMISE';
ALTER TYPE "DecisionOutcome" ADD VALUE 'PARTIELLE';

-- AlterEnum
ALTER TYPE "GradeStatus" ADD VALUE 'ABSENT_JUSTIFIE';

-- AlterEnum
ALTER TYPE "JustificationStatus" ADD VALUE 'COMPLEMENT_DEMANDE';

-- AlterEnum
ALTER TYPE "LoanStatus" ADD VALUE 'ANNULE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PageVisibility" ADD VALUE 'DEPARTEMENTS';
ALTER TYPE "PageVisibility" ADD VALUE 'GROUPES';

-- DropForeignKey
ALTER TABLE "Justification" DROP CONSTRAINT "Justification_absenceId_fkey";

-- DropIndex
DROP INDEX "Justification_absenceId_key";

-- AlterTable
ALTER TABLE "Absence" ADD COLUMN     "justificationId" TEXT,
ADD COLUMN     "kind" "AbsenceKind" NOT NULL DEFAULT 'ABSENCE',
ADD COLUMN     "lateMinutes" INTEGER;

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "lockedAt" TIMESTAMPTZ(3),
ADD COLUMN     "lockedById" TEXT,
ADD COLUMN     "statusComment" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMPTZ(3),
ADD COLUMN     "validatedAt" TIMESTAMPTZ(3),
ADD COLUMN     "validatedById" TEXT;

-- AlterTable
ALTER TABLE "CoursePage" ADD COLUMN     "publishAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "CourseSpace" ADD COLUMN     "archivedAt" TIMESTAMPTZ(3),
ADD COLUMN     "sourceSpaceId" TEXT,
ADD COLUMN     "status" "CourseSpaceStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "CourseStaff" ADD COLUMN     "coTeaching" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "coTeachingShare" DOUBLE PRECISION NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "EquipmentCategory" ADD COLUMN     "pickupLocation" TEXT,
ADD COLUMN     "pickupRoomId" TEXT;

-- AlterTable
ALTER TABLE "Evaluation" ADD COLUMN     "publishAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "JuryDecision" ADD COLUMN     "code" TEXT,
ADD COLUMN     "decidedById" TEXT;

-- AlterTable
ALTER TABLE "Justification" ADD COLUMN     "category" "JustificationCategory" NOT NULL DEFAULT 'AUTRE',
ADD COLUMN     "comment" TEXT,
ADD COLUMN     "complementRequest" TEXT,
ADD COLUMN     "documentDeleteAt" TIMESTAMPTZ(3),
ADD COLUMN     "documentDeletedAt" TIMESTAMPTZ(3),
ADD COLUMN     "documentKey" TEXT,
ADD COLUMN     "documentMime" TEXT,
ADD COLUMN     "documentName" TEXT,
ADD COLUMN     "documentSize" INTEGER,
ADD COLUMN     "late" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reasonCode" TEXT,
ADD COLUMN     "reasonLabel" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMPTZ(3),
ADD COLUMN     "needId" TEXT,
ADD COLUMN     "pickupLocation" TEXT,
ADD COLUMN     "pickupRoomId" TEXT,
ADD COLUMN     "projectKind" "LoanProjectKind";

-- AlterTable
ALTER TABLE "OrganizationSetting" ADD COLUMN     "updatedById" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "siteId" TEXT;

-- AlterTable
ALTER TABLE "RoomBooking" ADD COLUMN     "attendance" INTEGER,
ADD COLUMN     "decidedAt" TIMESTAMPTZ(3),
ADD COLUMN     "decidedById" TEXT,
ADD COLUMN     "refusalReason" TEXT,
ADD COLUMN     "seriesId" TEXT;

-- AlterTable
ALTER TABLE "RoomDepartment" ADD COLUMN     "bookingMode" "BookingMode" NOT NULL DEFAULT 'MANUELLE',
ADD COLUMN     "priority" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "coursePageId" TEXT;

-- AlterTable
ALTER TABLE "TeacherConstraint" ADD COLUMN     "afterLock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "contestationCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "courseId" TEXT,
ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "retainedEndMinute" INTEGER,
ADD COLUMN     "retainedStartMinute" INTEGER,
ADD COLUMN     "retainedWeekdays" INTEGER[],
ADD COLUMN     "scope" "ConstraintScope" NOT NULL DEFAULT 'TOUTES_MATIERES',
ADD COLUMN     "sessionKind" "SessionKind",
ADD COLUMN     "transmissionNote" TEXT,
ADD COLUMN     "transmittedAt" TIMESTAMPTZ(3),
ADD COLUMN     "transmittedById" TEXT;

-- CreateTable
CREATE TABLE "SettingRevision" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "settingId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "value" JSONB NOT NULL,
    "authorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SettingRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationConnector" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "scopeId" TEXT,
    "kind" "IntegrationKind" NOT NULL,
    "name" TEXT NOT NULL,
    "status" "IntegrationStatus" NOT NULL DEFAULT 'INACTIF',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB NOT NULL DEFAULT '{}',
    "secretRef" TEXT,
    "lastCheckedAt" TIMESTAMPTZ(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "IntegrationConnector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Accommodation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "kind" "AccommodationKind" NOT NULL,
    "extraTimeRatio" DOUBLE PRECISION,
    "validFrom" DATE,
    "validUntil" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Accommodation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteTravel" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fromSiteId" TEXT NOT NULL,
    "toSiteId" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SiteTravel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceReduction" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "kind" "ReductionKind" NOT NULL,
    "label" TEXT NOT NULL,
    "hours" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ServiceReduction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConstraintWindow" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "opensOn" DATE NOT NULL,
    "closesOn" DATE NOT NULL,
    "lockedAt" TIMESTAMPTZ(3),
    "lockedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ConstraintWindow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomBlock" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "kind" "RoomBlockKind" NOT NULL DEFAULT 'AUTRE',
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RoomBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IcsFeed" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "IcsFeedKind" NOT NULL,
    "targetId" TEXT NOT NULL,
    "epoch" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMPTZ(3),
    "revokedById" TEXT,
    "lastUsedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "IcsFeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseEquipmentNeed" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "quantityPerStudent" INTEGER NOT NULL DEFAULT 1,
    "deadline" TIMESTAMPTZ(3) NOT NULL,
    "instruction" TEXT,
    "declaredById" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseEquipmentNeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoursePageAudience" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "departmentId" TEXT,
    "groupId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CoursePageAudience_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionAttendance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "closedAt" TIMESTAMPTZ(3) NOT NULL,
    "closedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SessionAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MakeUpRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "MakeUpStatus" NOT NULL DEFAULT 'DEMANDE',
    "reason" TEXT NOT NULL,
    "response" TEXT,
    "automatic" BOOLEAN NOT NULL DEFAULT false,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "scheduledAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MakeUpRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JuryLock" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "lockedAt" TIMESTAMPTZ(3) NOT NULL,
    "lockedById" TEXT NOT NULL,
    "publishAt" TIMESTAMPTZ(3),
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "JuryLock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SettingRevision_organizationId_idx" ON "SettingRevision"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "SettingRevision_settingId_version_key" ON "SettingRevision"("settingId", "version");

-- CreateIndex
CREATE INDEX "IntegrationConnector_organizationId_idx" ON "IntegrationConnector"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationConnector_organizationId_kind_name_key" ON "IntegrationConnector"("organizationId", "kind", "name");

-- CreateIndex
CREATE INDEX "Accommodation_organizationId_idx" ON "Accommodation"("organizationId");

-- CreateIndex
CREATE INDEX "Accommodation_enrollmentId_idx" ON "Accommodation"("enrollmentId");

-- CreateIndex
CREATE INDEX "Site_organizationId_idx" ON "Site"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Site_organizationId_code_key" ON "Site"("organizationId", "code");

-- CreateIndex
CREATE INDEX "SiteTravel_organizationId_idx" ON "SiteTravel"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "SiteTravel_fromSiteId_toSiteId_key" ON "SiteTravel"("fromSiteId", "toSiteId");

-- CreateIndex
CREATE INDEX "ServiceReduction_organizationId_teacherId_idx" ON "ServiceReduction"("organizationId", "teacherId");

-- CreateIndex
CREATE INDEX "ConstraintWindow_organizationId_idx" ON "ConstraintWindow"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ConstraintWindow_departmentId_periodId_key" ON "ConstraintWindow"("departmentId", "periodId");

-- CreateIndex
CREATE INDEX "RoomBlock_organizationId_idx" ON "RoomBlock"("organizationId");

-- CreateIndex
CREATE INDEX "RoomBlock_roomId_startsAt_idx" ON "RoomBlock"("roomId", "startsAt");

-- CreateIndex
CREATE INDEX "IcsFeed_organizationId_idx" ON "IcsFeed"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "IcsFeed_organizationId_kind_targetId_key" ON "IcsFeed"("organizationId", "kind", "targetId");

-- CreateIndex
CREATE INDEX "CourseEquipmentNeed_organizationId_idx" ON "CourseEquipmentNeed"("organizationId");

-- CreateIndex
CREATE INDEX "CourseEquipmentNeed_categoryId_idx" ON "CourseEquipmentNeed"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseEquipmentNeed_sessionId_categoryId_key" ON "CourseEquipmentNeed"("sessionId", "categoryId");

-- CreateIndex
CREATE INDEX "CoursePageAudience_organizationId_idx" ON "CoursePageAudience"("organizationId");

-- CreateIndex
CREATE INDEX "CoursePageAudience_pageId_idx" ON "CoursePageAudience"("pageId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionAttendance_sessionId_key" ON "SessionAttendance"("sessionId");

-- CreateIndex
CREATE INDEX "SessionAttendance_organizationId_idx" ON "SessionAttendance"("organizationId");

-- CreateIndex
CREATE INDEX "MakeUpRequest_organizationId_status_idx" ON "MakeUpRequest"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MakeUpRequest_evaluationId_studentId_key" ON "MakeUpRequest"("evaluationId", "studentId");

-- CreateIndex
CREATE INDEX "JuryLock_organizationId_idx" ON "JuryLock"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "JuryLock_periodId_programId_key" ON "JuryLock"("periodId", "programId");

-- CreateIndex
CREATE INDEX "Absence_justificationId_idx" ON "Absence"("justificationId");

-- CreateIndex
CREATE INDEX "Justification_studentId_idx" ON "Justification"("studentId");

-- CreateIndex
CREATE INDEX "RoomBooking_seriesId_idx" ON "RoomBooking"("seriesId");

-- CreateIndex
CREATE INDEX "Session_coursePageId_idx" ON "Session"("coursePageId");

-- AddForeignKey
ALTER TABLE "SettingRevision" ADD CONSTRAINT "SettingRevision_settingId_fkey" FOREIGN KEY ("settingId") REFERENCES "OrganizationSetting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Accommodation" ADD CONSTRAINT "Accommodation_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteTravel" ADD CONSTRAINT "SiteTravel_fromSiteId_fkey" FOREIGN KEY ("fromSiteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteTravel" ADD CONSTRAINT "SiteTravel_toSiteId_fkey" FOREIGN KEY ("toSiteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceReduction" ADD CONSTRAINT "ServiceReduction_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceReduction" ADD CONSTRAINT "ServiceReduction_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstraintWindow" ADD CONSTRAINT "ConstraintWindow_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_coursePageId_fkey" FOREIGN KEY ("coursePageId") REFERENCES "CoursePage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomBlock" ADD CONSTRAINT "RoomBlock_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentCategory" ADD CONSTRAINT "EquipmentCategory_pickupRoomId_fkey" FOREIGN KEY ("pickupRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_pickupRoomId_fkey" FOREIGN KEY ("pickupRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_needId_fkey" FOREIGN KEY ("needId") REFERENCES "CourseEquipmentNeed"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseEquipmentNeed" ADD CONSTRAINT "CourseEquipmentNeed_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseEquipmentNeed" ADD CONSTRAINT "CourseEquipmentNeed_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "EquipmentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseEquipmentNeed" ADD CONSTRAINT "CourseEquipmentNeed_declaredById_fkey" FOREIGN KEY ("declaredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePageAudience" ADD CONSTRAINT "CoursePageAudience_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "CoursePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePageAudience" ADD CONSTRAINT "CoursePageAudience_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Absence" ADD CONSTRAINT "Absence_justificationId_fkey" FOREIGN KEY ("justificationId") REFERENCES "Justification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionAttendance" ADD CONSTRAINT "SessionAttendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeUpRequest" ADD CONSTRAINT "MakeUpRequest_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeUpRequest" ADD CONSTRAINT "MakeUpRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuryLock" ADD CONSTRAINT "JuryLock_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuryLock" ADD CONSTRAINT "JuryLock_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reprise des données : justificatifs liés aux absences, aménagements en lignes
UPDATE "Absence" a SET "justificationId" = j."id" FROM "Justification" j WHERE j."absenceId" = a."id";
INSERT INTO "Accommodation" ("id", "organizationId", "enrollmentId", "kind", "extraTimeRatio", "updatedAt")
SELECT 'acc_' || md5(e."id" || x.code), e."organizationId", e."id",
  CASE x.code WHEN 'tiers-temps' THEN 'TIERS_TEMPS' WHEN 'salle-isolee' THEN 'SALLE_ISOLEE' ELSE 'AUTRE' END::"AccommodationKind",
  CASE x.code WHEN 'tiers-temps' THEN 0.33 ELSE NULL END, CURRENT_TIMESTAMP
FROM "Enrollment" e CROSS JOIN LATERAL unnest(e."accommodations") AS x(code);

ALTER TABLE "Justification" DROP COLUMN "absenceId", DROP COLUMN "documentReceived";
ALTER TABLE "Enrollment" DROP COLUMN "accommodations";
