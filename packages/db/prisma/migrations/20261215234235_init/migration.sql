-- CreateEnum
CREATE TYPE "OrganizationKind" AS ENUM ('ETABLISSEMENT', 'COMPOSANTE', 'DEPARTEMENT');

-- CreateEnum
CREATE TYPE "ModuleKey" AS ENUM ('REFERENTIEL', 'PREVISIONNEL', 'CONTRAINTES', 'EMPLOI_DU_TEMPS', 'SALLES', 'MATERIEL', 'COURS', 'SCOLARITE', 'NOTIFICATIONS');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ETUDIANT', 'ENSEIGNANT', 'VACATAIRE', 'RESPONSABLE_EDT', 'RESPONSABLE_FORMATION', 'CHEF_DEPARTEMENT', 'GESTIONNAIRE', 'SECRETARIAT', 'DIRECTION', 'ADMIN');

-- CreateEnum
CREATE TYPE "TeacherStatus" AS ENUM ('TITULAIRE', 'CONTRACTUEL', 'VACATAIRE', 'ATER', 'DOCTORANT');

-- CreateEnum
CREATE TYPE "CalendarEventKind" AS ENUM ('FERIE', 'VACANCES', 'FERMETURE', 'EXAMEN', 'SEMAINE_ENTREPRISE', 'AUTRE');

-- CreateEnum
CREATE TYPE "GroupKind" AS ENUM ('PROMOTION', 'TD', 'TP');

-- CreateEnum
CREATE TYPE "Regime" AS ENUM ('FI', 'ALTERNANCE', 'FC');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('INSCRIT', 'DEMISSIONNAIRE', 'REDOUBLANT', 'DIPLOME');

-- CreateEnum
CREATE TYPE "RoomType" AS ENUM ('AMPHI', 'SALLE_TD', 'SALLE_INFO', 'LABO', 'STUDIO', 'AUTRE');

-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('CM', 'TD', 'TP', 'PTUT', 'EVALUATION', 'SAE', 'AUTRE');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('BROUILLON', 'VALIDE', 'HORS_SERVICE');

-- CreateEnum
CREATE TYPE "EvaluationKind" AS ENUM ('DS', 'CONTROLE_CONTINU', 'TP_NOTE', 'ORAL', 'PROJET', 'SAE', 'AUTRE');

-- CreateEnum
CREATE TYPE "WishKind" AS ENUM ('JOUR_PREFERE', 'JOUR_A_EVITER', 'PLAGE_PREFEREE', 'PLAGE_A_EVITER', 'SALLE_PREFEREE', 'ENCHAINEMENT');

-- CreateEnum
CREATE TYPE "ConstraintKind" AS ENUM ('INDISPONIBILITE', 'PLAGE_SOUHAITEE', 'MAX_HEURES_JOUR', 'MAX_JOURS_SEMAINE', 'PAS_DE_COURS_TARDIF', 'REGROUPEMENT_JOURS', 'AUTRE');

-- CreateEnum
CREATE TYPE "ConstraintRecurrence" AS ENUM ('PONCTUELLE', 'HEBDOMADAIRE', 'TOUTES_LES_SEMAINES_PAIRES', 'TOUTES_LES_SEMAINES_IMPAIRES', 'PERIODE');

-- CreateEnum
CREATE TYPE "ConstraintHardness" AS ENUM ('DURE', 'PREFERENCE');

-- CreateEnum
CREATE TYPE "ConstraintStatus" AS ENUM ('BROUILLON', 'SOUMISE', 'ACCEPTEE_DURE', 'ACCEPTEE_PREFERENCE', 'REFUSEE', 'EXPIREE');

-- CreateEnum
CREATE TYPE "DecisionOutcome" AS ENUM ('ACCEPTEE_DURE', 'ACCEPTEE_PREFERENCE', 'REFUSEE', 'EXPIREE');

-- CreateEnum
CREATE TYPE "DraftStatus" AS ENUM ('EN_ATTENTE', 'EN_CALCUL', 'CALCULE', 'VERIFIE', 'PUBLIE', 'ARCHIVE', 'ECHEC');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('BROUILLON', 'PUBLIEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "SessionChangeKind" AS ENUM ('CREATION', 'DEPLACEMENT', 'CHANGEMENT_SALLE', 'CHANGEMENT_ENSEIGNANT', 'ANNULATION', 'MODIFICATION');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DEMANDEE', 'CONFIRMEE', 'REFUSEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "EquipmentCondition" AS ENUM ('NEUF', 'BON', 'USE', 'DEGRADE', 'HORS_SERVICE');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('DISPONIBLE', 'SORTI', 'MAINTENANCE', 'RETIRE');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('DEMANDE', 'VALIDE', 'SORTI', 'RENDU', 'EN_RETARD', 'REFUSE');

-- CreateEnum
CREATE TYPE "IncidentKind" AS ENUM ('PANNE', 'DEGRADATION', 'PERTE', 'VOL', 'AUTRE');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('OUVERT', 'EN_REPARATION', 'RESOLU', 'CLOS_SANS_SUITE');

-- CreateEnum
CREATE TYPE "PageVisibility" AS ENUM ('ENSEIGNANTS', 'INSCRITS', 'ORGANISATION');

-- CreateEnum
CREATE TYPE "GradeStatus" AS ENUM ('NOTE', 'ABSENT', 'DISPENSE', 'DEFAILLANT');

-- CreateEnum
CREATE TYPE "AbsenceStatus" AS ENUM ('NON_JUSTIFIEE', 'EN_ATTENTE', 'JUSTIFIEE');

-- CreateEnum
CREATE TYPE "JustificationStatus" AS ENUM ('EN_ATTENTE', 'ACCEPTEE', 'REFUSEE');

-- CreateEnum
CREATE TYPE "JuryOutcome" AS ENUM ('VALIDE', 'VALIDE_PAR_COMPENSATION', 'AJOURNE', 'AJOURNE_DEFAILLANT', 'RATTRAPAGE', 'AUTORISE_A_REDOUBLER', 'EXCLU');

-- CreateEnum
CREATE TYPE "InternshipStatus" AS ENUM ('RECHERCHE', 'CONVENTION_SIGNEE', 'EN_COURS', 'TERMINE', 'ANNULE');

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('CONTRAINTE', 'EMPLOI_DU_TEMPS', 'PRET_MATERIEL', 'COURS', 'NOTE', 'ABSENCE', 'SYSTEME');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "parentId" TEXT,
    "kind" "OrganizationKind" NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Paris',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationModule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "scopeId" TEXT NOT NULL,
    "module" "ModuleKey" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "options" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "OrganizationModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrganizationSetting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "scopeId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "OrganizationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ssoProvider" TEXT NOT NULL,
    "ssoSubject" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scopeId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "validFrom" DATE,
    "validUntil" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "TeacherStatus" NOT NULL,
    "annualServiceHours" DOUBLE PRECISION,
    "homeDepartmentId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TeacherProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentNumber" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StudentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "current" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Period" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Period_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "scopeId" TEXT,
    "kind" "CalendarEventKind" NOT NULL,
    "title" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "groupId" TEXT,
    "blocksSessions" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Program" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "parentId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competency" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Competency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeachingUnit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "competencyId" TEXT,
    "periodId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ects" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TeachingUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "parentId" TEXT,
    "kind" "GroupKind" NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "regime" "Regime" NOT NULL DEFAULT 'FI',
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'INSCRIT',
    "accommodations" TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnrollmentGroup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EnrollmentGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "building" TEXT,
    "capacity" INTEGER NOT NULL,
    "type" "RoomType" NOT NULL,
    "equipment" TEXT[],
    "accessiblePmr" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomDepartment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "owner" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RoomDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "hoursCm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursTd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursTp" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursPtut" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sessionMinutes" INTEGER NOT NULL DEFAULT 90,
    "groupsTd" INTEGER NOT NULL DEFAULT 1,
    "groupsTp" INTEGER NOT NULL DEFAULT 1,
    "status" "CourseStatus" NOT NULL DEFAULT 'BROUILLON',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseCoefficient" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "teachingUnitId" TEXT NOT NULL,
    "coefficient" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseCoefficient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseStaff" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "hoursCm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursTd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursTp" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursPtut" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "groupsTd" INTEGER NOT NULL DEFAULT 0,
    "groupsTp" INTEGER NOT NULL DEFAULT 0,
    "lead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" "SessionKind" NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "isEvaluation" BOOLEAN NOT NULL DEFAULT false,
    "evaluationKind" "EvaluationKind",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProgressionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressionDependency" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "prerequisiteId" TEXT NOT NULL,
    "minGapDays" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProgressionDependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseRequirement" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "sessionKind" "SessionKind",
    "roomType" "RoomType",
    "equipment" TEXT[],
    "material" TEXT[],
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementWish" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "userId" TEXT,
    "kind" "WishKind" NOT NULL,
    "weekday" INTEGER,
    "startMinute" INTEGER,
    "endMinute" INTEGER,
    "roomId" TEXT,
    "weight" INTEGER NOT NULL DEFAULT 3,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PlacementWish_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherConstraint" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "periodId" TEXT,
    "kind" "ConstraintKind" NOT NULL,
    "recurrence" "ConstraintRecurrence" NOT NULL DEFAULT 'PONCTUELLE',
    "startsOn" DATE,
    "endsOn" DATE,
    "weekdays" INTEGER[],
    "startMinute" INTEGER,
    "endMinute" INTEGER,
    "value" DOUBLE PRECISION,
    "reason" TEXT NOT NULL,
    "attachmentKey" TEXT,
    "hardness" "ConstraintHardness" NOT NULL DEFAULT 'DURE',
    "weight" INTEGER NOT NULL DEFAULT 5,
    "status" "ConstraintStatus" NOT NULL DEFAULT 'BROUILLON',
    "submittedAt" TIMESTAMPTZ(3),
    "expiresAt" TIMESTAMPTZ(3),
    "estimatedImpact" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TeacherConstraint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConstraintDecision" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "constraintId" TEXT NOT NULL,
    "authorId" TEXT,
    "outcome" "DecisionOutcome" NOT NULL,
    "reason" TEXT NOT NULL,
    "decidedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ConstraintDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableDraft" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "seed" INTEGER NOT NULL,
    "solverVersion" TEXT NOT NULL,
    "status" "DraftStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "verificationReport" JSONB,
    "indicators" JSONB,
    "createdById" TEXT,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TimetableDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "draftId" TEXT,
    "courseId" TEXT NOT NULL,
    "progressionItemId" TEXT,
    "kind" "SessionKind" NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'BROUILLON',
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "roomId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionGroup" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SessionGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionTeacher" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SessionTeacher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionChange" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "kind" "SessionChangeKind" NOT NULL,
    "authorId" TEXT,
    "reason" TEXT,
    "before" JSONB,
    "after" JSONB,
    "notifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SessionChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomBooking" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "bookedById" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'DEMANDEE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RoomBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "departmentId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EquipmentCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "maxDurationHours" INTEGER NOT NULL,
    "minNoticeHours" INTEGER NOT NULL DEFAULT 24,
    "allowedWindows" JSONB NOT NULL DEFAULT '[]',
    "maxItemsPerLoan" INTEGER NOT NULL DEFAULT 5,
    "requiresValidation" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LoanRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "inventoryNumber" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'BON',
    "status" "EquipmentStatus" NOT NULL DEFAULT 'DISPONIBLE',
    "accessories" TEXT[],
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EquipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "borrowerId" TEXT NOT NULL,
    "validatedById" TEXT,
    "status" "LoanStatus" NOT NULL DEFAULT 'DEMANDE',
    "plannedStart" TIMESTAMPTZ(3) NOT NULL,
    "plannedEnd" TIMESTAMPTZ(3) NOT NULL,
    "pickedUpAt" TIMESTAMPTZ(3),
    "returnedAt" TIMESTAMPTZ(3),
    "projectReason" TEXT NOT NULL,
    "sessionId" TEXT,
    "decisionNote" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "returnCondition" "EquipmentCondition",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LoanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentIncident" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "loanId" TEXT,
    "reportedById" TEXT,
    "kind" "IncidentKind" NOT NULL,
    "description" TEXT NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'OUVERT',
    "resolvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "EquipmentIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseSpace" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseSpace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoursePage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "parentId" TEXT,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "contentMd" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "PageVisibility" NOT NULL DEFAULT 'INSCRITS',
    "authorId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CoursePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoursePageVersion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "contentMd" TEXT NOT NULL,
    "authorId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CoursePageVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "pageId" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evaluation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "groupId" TEXT,
    "title" TEXT NOT NULL,
    "kind" "EvaluationKind" NOT NULL,
    "date" DATE,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grade" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "GradeStatus" NOT NULL DEFAULT 'NOTE',
    "value" DECIMAL(5,2),
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Grade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Absence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sessionId" TEXT,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "AbsenceStatus" NOT NULL DEFAULT 'NON_JUSTIFIEE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Absence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Justification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "absenceId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" "JustificationStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "documentReceived" BOOLEAN NOT NULL DEFAULT false,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Justification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SemesterResult" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "average" DECIMAL(5,2),
    "ectsEarned" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SemesterResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UeResult" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "semesterResultId" TEXT NOT NULL,
    "teachingUnitId" TEXT NOT NULL,
    "average" DECIMAL(5,2),
    "validated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UeResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JuryDecision" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "semesterResultId" TEXT NOT NULL,
    "outcome" "JuryOutcome" NOT NULL,
    "juryDate" DATE NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "JuryDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Internship" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "tutorId" TEXT,
    "companyName" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "InternshipStatus" NOT NULL DEFAULT 'RECHERCHE',
    "startsOn" DATE,
    "endsOn" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Internship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Organization_organizationId_idx" ON "Organization"("organizationId");

-- CreateIndex
CREATE INDEX "Organization_parentId_idx" ON "Organization"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_organizationId_code_key" ON "Organization"("organizationId", "code");

-- CreateIndex
CREATE INDEX "OrganizationModule_organizationId_idx" ON "OrganizationModule"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationModule_scopeId_module_key" ON "OrganizationModule"("scopeId", "module");

-- CreateIndex
CREATE INDEX "OrganizationSetting_organizationId_idx" ON "OrganizationSetting"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganizationSetting_scopeId_key_key" ON "OrganizationSetting"("scopeId", "key");

-- CreateIndex
CREATE INDEX "User_organizationId_idx" ON "User"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_ssoProvider_ssoSubject_key" ON "User"("organizationId", "ssoProvider", "ssoSubject");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_email_key" ON "User"("organizationId", "email");

-- CreateIndex
CREATE INDEX "Membership_organizationId_idx" ON "Membership"("organizationId");

-- CreateIndex
CREATE INDEX "Membership_scopeId_role_idx" ON "Membership"("scopeId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_scopeId_role_key" ON "Membership"("userId", "scopeId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherProfile_userId_key" ON "TeacherProfile"("userId");

-- CreateIndex
CREATE INDEX "TeacherProfile_organizationId_idx" ON "TeacherProfile"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherProfile_organizationId_code_key" ON "TeacherProfile"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_userId_key" ON "StudentProfile"("userId");

-- CreateIndex
CREATE INDEX "StudentProfile_organizationId_idx" ON "StudentProfile"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_organizationId_studentNumber_key" ON "StudentProfile"("organizationId", "studentNumber");

-- CreateIndex
CREATE INDEX "AcademicYear_organizationId_idx" ON "AcademicYear"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicYear_organizationId_label_key" ON "AcademicYear"("organizationId", "label");

-- CreateIndex
CREATE INDEX "Period_organizationId_idx" ON "Period"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Period_academicYearId_code_key" ON "Period"("academicYearId", "code");

-- CreateIndex
CREATE INDEX "CalendarEvent_organizationId_academicYearId_startsOn_idx" ON "CalendarEvent"("organizationId", "academicYearId", "startsOn");

-- CreateIndex
CREATE INDEX "CalendarEvent_groupId_idx" ON "CalendarEvent"("groupId");

-- CreateIndex
CREATE INDEX "Program_organizationId_idx" ON "Program"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Program_departmentId_code_key" ON "Program"("departmentId", "code");

-- CreateIndex
CREATE INDEX "Competency_organizationId_idx" ON "Competency"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Competency_programId_code_key" ON "Competency"("programId", "code");

-- CreateIndex
CREATE INDEX "TeachingUnit_organizationId_idx" ON "TeachingUnit"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TeachingUnit_programId_periodId_code_key" ON "TeachingUnit"("programId", "periodId", "code");

-- CreateIndex
CREATE INDEX "Group_organizationId_idx" ON "Group"("organizationId");

-- CreateIndex
CREATE INDEX "Group_parentId_idx" ON "Group"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Group_academicYearId_programId_name_key" ON "Group"("academicYearId", "programId", "name");

-- CreateIndex
CREATE INDEX "Enrollment_organizationId_programId_idx" ON "Enrollment"("organizationId", "programId");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_studentId_academicYearId_key" ON "Enrollment"("studentId", "academicYearId");

-- CreateIndex
CREATE INDEX "EnrollmentGroup_organizationId_idx" ON "EnrollmentGroup"("organizationId");

-- CreateIndex
CREATE INDEX "EnrollmentGroup_groupId_idx" ON "EnrollmentGroup"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "EnrollmentGroup_enrollmentId_groupId_key" ON "EnrollmentGroup"("enrollmentId", "groupId");

-- CreateIndex
CREATE INDEX "Room_organizationId_idx" ON "Room"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Room_organizationId_code_key" ON "Room"("organizationId", "code");

-- CreateIndex
CREATE INDEX "RoomDepartment_organizationId_idx" ON "RoomDepartment"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "RoomDepartment_roomId_departmentId_key" ON "RoomDepartment"("roomId", "departmentId");

-- CreateIndex
CREATE INDEX "Course_organizationId_departmentId_idx" ON "Course"("organizationId", "departmentId");

-- CreateIndex
CREATE INDEX "Course_periodId_idx" ON "Course"("periodId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_academicYearId_programId_code_key" ON "Course"("academicYearId", "programId", "code");

-- CreateIndex
CREATE INDEX "CourseCoefficient_organizationId_idx" ON "CourseCoefficient"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseCoefficient_courseId_teachingUnitId_key" ON "CourseCoefficient"("courseId", "teachingUnitId");

-- CreateIndex
CREATE INDEX "CourseStaff_organizationId_idx" ON "CourseStaff"("organizationId");

-- CreateIndex
CREATE INDEX "CourseStaff_teacherId_idx" ON "CourseStaff"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseStaff_courseId_teacherId_key" ON "CourseStaff"("courseId", "teacherId");

-- CreateIndex
CREATE INDEX "ProgressionItem_organizationId_idx" ON "ProgressionItem"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressionItem_courseId_position_key" ON "ProgressionItem"("courseId", "position");

-- CreateIndex
CREATE INDEX "ProgressionDependency_organizationId_idx" ON "ProgressionDependency"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressionDependency_itemId_prerequisiteId_key" ON "ProgressionDependency"("itemId", "prerequisiteId");

-- CreateIndex
CREATE INDEX "CourseRequirement_organizationId_idx" ON "CourseRequirement"("organizationId");

-- CreateIndex
CREATE INDEX "CourseRequirement_courseId_idx" ON "CourseRequirement"("courseId");

-- CreateIndex
CREATE INDEX "PlacementWish_organizationId_idx" ON "PlacementWish"("organizationId");

-- CreateIndex
CREATE INDEX "PlacementWish_courseId_idx" ON "PlacementWish"("courseId");

-- CreateIndex
CREATE INDEX "TeacherConstraint_organizationId_departmentId_status_idx" ON "TeacherConstraint"("organizationId", "departmentId", "status");

-- CreateIndex
CREATE INDEX "TeacherConstraint_teacherId_idx" ON "TeacherConstraint"("teacherId");

-- CreateIndex
CREATE INDEX "ConstraintDecision_organizationId_idx" ON "ConstraintDecision"("organizationId");

-- CreateIndex
CREATE INDEX "ConstraintDecision_constraintId_idx" ON "ConstraintDecision"("constraintId");

-- CreateIndex
CREATE INDEX "TimetableDraft_organizationId_idx" ON "TimetableDraft"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TimetableDraft_departmentId_periodId_version_key" ON "TimetableDraft"("departmentId", "periodId", "version");

-- CreateIndex
CREATE INDEX "Session_organizationId_departmentId_startsAt_idx" ON "Session"("organizationId", "departmentId", "startsAt");

-- CreateIndex
CREATE INDEX "Session_draftId_idx" ON "Session"("draftId");

-- CreateIndex
CREATE INDEX "Session_roomId_startsAt_idx" ON "Session"("roomId", "startsAt");

-- CreateIndex
CREATE INDEX "Session_courseId_idx" ON "Session"("courseId");

-- CreateIndex
CREATE INDEX "SessionGroup_organizationId_idx" ON "SessionGroup"("organizationId");

-- CreateIndex
CREATE INDEX "SessionGroup_groupId_idx" ON "SessionGroup"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionGroup_sessionId_groupId_key" ON "SessionGroup"("sessionId", "groupId");

-- CreateIndex
CREATE INDEX "SessionTeacher_organizationId_idx" ON "SessionTeacher"("organizationId");

-- CreateIndex
CREATE INDEX "SessionTeacher_teacherId_idx" ON "SessionTeacher"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionTeacher_sessionId_teacherId_key" ON "SessionTeacher"("sessionId", "teacherId");

-- CreateIndex
CREATE INDEX "SessionChange_organizationId_idx" ON "SessionChange"("organizationId");

-- CreateIndex
CREATE INDEX "SessionChange_sessionId_idx" ON "SessionChange"("sessionId");

-- CreateIndex
CREATE INDEX "RoomBooking_organizationId_idx" ON "RoomBooking"("organizationId");

-- CreateIndex
CREATE INDEX "RoomBooking_roomId_startsAt_idx" ON "RoomBooking"("roomId", "startsAt");

-- CreateIndex
CREATE INDEX "EquipmentCategory_organizationId_idx" ON "EquipmentCategory"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentCategory_organizationId_name_key" ON "EquipmentCategory"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "LoanRule_categoryId_key" ON "LoanRule"("categoryId");

-- CreateIndex
CREATE INDEX "LoanRule_organizationId_idx" ON "LoanRule"("organizationId");

-- CreateIndex
CREATE INDEX "EquipmentItem_organizationId_categoryId_idx" ON "EquipmentItem"("organizationId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentItem_organizationId_inventoryNumber_key" ON "EquipmentItem"("organizationId", "inventoryNumber");

-- CreateIndex
CREATE INDEX "Loan_organizationId_status_idx" ON "Loan"("organizationId", "status");

-- CreateIndex
CREATE INDEX "Loan_borrowerId_idx" ON "Loan"("borrowerId");

-- CreateIndex
CREATE INDEX "LoanItem_organizationId_idx" ON "LoanItem"("organizationId");

-- CreateIndex
CREATE INDEX "LoanItem_itemId_idx" ON "LoanItem"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "LoanItem_loanId_itemId_key" ON "LoanItem"("loanId", "itemId");

-- CreateIndex
CREATE INDEX "EquipmentIncident_organizationId_status_idx" ON "EquipmentIncident"("organizationId", "status");

-- CreateIndex
CREATE INDEX "EquipmentIncident_itemId_idx" ON "EquipmentIncident"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseSpace_courseId_key" ON "CourseSpace"("courseId");

-- CreateIndex
CREATE INDEX "CourseSpace_organizationId_idx" ON "CourseSpace"("organizationId");

-- CreateIndex
CREATE INDEX "CoursePage_organizationId_idx" ON "CoursePage"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CoursePage_spaceId_parentId_slug_key" ON "CoursePage"("spaceId", "parentId", "slug");

-- CreateIndex
CREATE INDEX "CoursePageVersion_organizationId_idx" ON "CoursePageVersion"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CoursePageVersion_pageId_version_key" ON "CoursePageVersion"("pageId", "version");

-- CreateIndex
CREATE INDEX "Attachment_organizationId_idx" ON "Attachment"("organizationId");

-- CreateIndex
CREATE INDEX "Attachment_spaceId_idx" ON "Attachment"("spaceId");

-- CreateIndex
CREATE INDEX "Evaluation_organizationId_idx" ON "Evaluation"("organizationId");

-- CreateIndex
CREATE INDEX "Evaluation_courseId_idx" ON "Evaluation"("courseId");

-- CreateIndex
CREATE INDEX "Grade_organizationId_idx" ON "Grade"("organizationId");

-- CreateIndex
CREATE INDEX "Grade_studentId_idx" ON "Grade"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Grade_evaluationId_studentId_key" ON "Grade"("evaluationId", "studentId");

-- CreateIndex
CREATE INDEX "Absence_organizationId_studentId_idx" ON "Absence"("organizationId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Justification_absenceId_key" ON "Justification"("absenceId");

-- CreateIndex
CREATE INDEX "Justification_organizationId_status_idx" ON "Justification"("organizationId", "status");

-- CreateIndex
CREATE INDEX "SemesterResult_organizationId_idx" ON "SemesterResult"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "SemesterResult_studentId_periodId_key" ON "SemesterResult"("studentId", "periodId");

-- CreateIndex
CREATE INDEX "UeResult_organizationId_idx" ON "UeResult"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "UeResult_semesterResultId_teachingUnitId_key" ON "UeResult"("semesterResultId", "teachingUnitId");

-- CreateIndex
CREATE INDEX "JuryDecision_organizationId_idx" ON "JuryDecision"("organizationId");

-- CreateIndex
CREATE INDEX "JuryDecision_semesterResultId_idx" ON "JuryDecision"("semesterResultId");

-- CreateIndex
CREATE INDEX "Internship_organizationId_idx" ON "Internship"("organizationId");

-- CreateIndex
CREATE INDEX "Internship_studentId_idx" ON "Internship"("studentId");

-- CreateIndex
CREATE INDEX "Notification_organizationId_userId_readAt_idx" ON "Notification"("organizationId", "userId", "readAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationModule" ADD CONSTRAINT "OrganizationModule_scopeId_fkey" FOREIGN KEY ("scopeId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrganizationSetting" ADD CONSTRAINT "OrganizationSetting_scopeId_fkey" FOREIGN KEY ("scopeId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_scopeId_fkey" FOREIGN KEY ("scopeId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherProfile" ADD CONSTRAINT "TeacherProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Period" ADD CONSTRAINT "Period_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Program" ADD CONSTRAINT "Program_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competency" ADD CONSTRAINT "Competency_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingUnit" ADD CONSTRAINT "TeachingUnit_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingUnit" ADD CONSTRAINT "TeachingUnit_competencyId_fkey" FOREIGN KEY ("competencyId") REFERENCES "Competency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingUnit" ADD CONSTRAINT "TeachingUnit_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Group" ADD CONSTRAINT "Group_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnrollmentGroup" ADD CONSTRAINT "EnrollmentGroup_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnrollmentGroup" ADD CONSTRAINT "EnrollmentGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomDepartment" ADD CONSTRAINT "RoomDepartment_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseCoefficient" ADD CONSTRAINT "CourseCoefficient_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseCoefficient" ADD CONSTRAINT "CourseCoefficient_teachingUnitId_fkey" FOREIGN KEY ("teachingUnitId") REFERENCES "TeachingUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseStaff" ADD CONSTRAINT "CourseStaff_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseStaff" ADD CONSTRAINT "CourseStaff_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionItem" ADD CONSTRAINT "ProgressionItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionDependency" ADD CONSTRAINT "ProgressionDependency_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "ProgressionItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressionDependency" ADD CONSTRAINT "ProgressionDependency_prerequisiteId_fkey" FOREIGN KEY ("prerequisiteId") REFERENCES "ProgressionItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseRequirement" ADD CONSTRAINT "CourseRequirement_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementWish" ADD CONSTRAINT "PlacementWish_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementWish" ADD CONSTRAINT "PlacementWish_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherConstraint" ADD CONSTRAINT "TeacherConstraint_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstraintDecision" ADD CONSTRAINT "ConstraintDecision_constraintId_fkey" FOREIGN KEY ("constraintId") REFERENCES "TeacherConstraint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstraintDecision" ADD CONSTRAINT "ConstraintDecision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableDraft" ADD CONSTRAINT "TimetableDraft_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableDraft" ADD CONSTRAINT "TimetableDraft_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableDraft" ADD CONSTRAINT "TimetableDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "TimetableDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionGroup" ADD CONSTRAINT "SessionGroup_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionGroup" ADD CONSTRAINT "SessionGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionTeacher" ADD CONSTRAINT "SessionTeacher_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionTeacher" ADD CONSTRAINT "SessionTeacher_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionChange" ADD CONSTRAINT "SessionChange_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionChange" ADD CONSTRAINT "SessionChange_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomBooking" ADD CONSTRAINT "RoomBooking_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomBooking" ADD CONSTRAINT "RoomBooking_bookedById_fkey" FOREIGN KEY ("bookedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanRule" ADD CONSTRAINT "LoanRule_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "EquipmentCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentItem" ADD CONSTRAINT "EquipmentItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "EquipmentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_borrowerId_fkey" FOREIGN KEY ("borrowerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanItem" ADD CONSTRAINT "LoanItem_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanItem" ADD CONSTRAINT "LoanItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "EquipmentItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentIncident" ADD CONSTRAINT "EquipmentIncident_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "EquipmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentIncident" ADD CONSTRAINT "EquipmentIncident_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentIncident" ADD CONSTRAINT "EquipmentIncident_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseSpace" ADD CONSTRAINT "CourseSpace_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePage" ADD CONSTRAINT "CoursePage_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "CourseSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePage" ADD CONSTRAINT "CoursePage_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CoursePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePage" ADD CONSTRAINT "CoursePage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePageVersion" ADD CONSTRAINT "CoursePageVersion_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "CoursePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePageVersion" ADD CONSTRAINT "CoursePageVersion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "CourseSpace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "CoursePage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluation" ADD CONSTRAINT "Evaluation_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grade" ADD CONSTRAINT "Grade_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grade" ADD CONSTRAINT "Grade_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Absence" ADD CONSTRAINT "Absence_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Absence" ADD CONSTRAINT "Absence_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Justification" ADD CONSTRAINT "Justification_absenceId_fkey" FOREIGN KEY ("absenceId") REFERENCES "Absence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Justification" ADD CONSTRAINT "Justification_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Justification" ADD CONSTRAINT "Justification_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SemesterResult" ADD CONSTRAINT "SemesterResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SemesterResult" ADD CONSTRAINT "SemesterResult_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UeResult" ADD CONSTRAINT "UeResult_semesterResultId_fkey" FOREIGN KEY ("semesterResultId") REFERENCES "SemesterResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UeResult" ADD CONSTRAINT "UeResult_teachingUnitId_fkey" FOREIGN KEY ("teachingUnitId") REFERENCES "TeachingUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JuryDecision" ADD CONSTRAINT "JuryDecision_semesterResultId_fkey" FOREIGN KEY ("semesterResultId") REFERENCES "SemesterResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Internship" ADD CONSTRAINT "Internship_tutorId_fkey" FOREIGN KEY ("tutorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
