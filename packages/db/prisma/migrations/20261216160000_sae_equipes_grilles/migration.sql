-- CreateTable
CREATE TABLE "ProjectTeam" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "submittedAt" TIMESTAMPTZ(3),
    "submissionNote" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "ProjectTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectTeamMember" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "modulation" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "ProjectTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradingCriterion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "maxPoints" DECIMAL(5,2) NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "GradingCriterion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeamCriterionScore" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "criterionId" TEXT NOT NULL,
    "points" DECIMAL(5,2) NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "TeamCriterionScore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProjectTeam_evaluationId_name_key" ON "ProjectTeam"("evaluationId", "name");
CREATE INDEX "ProjectTeam_organizationId_idx" ON "ProjectTeam"("organizationId");
CREATE UNIQUE INDEX "ProjectTeamMember_evaluationId_studentId_key" ON "ProjectTeamMember"("evaluationId", "studentId");
CREATE UNIQUE INDEX "ProjectTeamMember_teamId_studentId_key" ON "ProjectTeamMember"("teamId", "studentId");
CREATE INDEX "ProjectTeamMember_organizationId_idx" ON "ProjectTeamMember"("organizationId");
CREATE INDEX "ProjectTeamMember_studentId_idx" ON "ProjectTeamMember"("studentId");
CREATE INDEX "GradingCriterion_organizationId_idx" ON "GradingCriterion"("organizationId");
CREATE INDEX "GradingCriterion_evaluationId_idx" ON "GradingCriterion"("evaluationId");
CREATE UNIQUE INDEX "TeamCriterionScore_teamId_criterionId_key" ON "TeamCriterionScore"("teamId", "criterionId");
CREATE INDEX "TeamCriterionScore_organizationId_idx" ON "TeamCriterionScore"("organizationId");

-- AddForeignKey
ALTER TABLE "ProjectTeam" ADD CONSTRAINT "ProjectTeam_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectTeamMember" ADD CONSTRAINT "ProjectTeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "ProjectTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectTeamMember" ADD CONSTRAINT "ProjectTeamMember_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GradingCriterion" ADD CONSTRAINT "GradingCriterion_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamCriterionScore" ADD CONSTRAINT "TeamCriterionScore_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "ProjectTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamCriterionScore" ADD CONSTRAINT "TeamCriterionScore_criterionId_fkey" FOREIGN KEY ("criterionId") REFERENCES "GradingCriterion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
