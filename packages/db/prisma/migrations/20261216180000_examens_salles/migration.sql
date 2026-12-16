-- CreateTable
CREATE TABLE "ExamRoomPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "evaluationId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "alternate" BOOLEAN NOT NULL DEFAULT false,
    "convokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ExamRoomPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSeat" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "seatNumber" INTEGER NOT NULL,
    "adapted" BOOLEAN NOT NULL DEFAULT false,
    "signedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ExamSeat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSupervisor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "isHead" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ExamSupervisor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamIncident" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "studentId" TEXT,
    "authorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamIncident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamRoomPlan_organizationId_idx" ON "ExamRoomPlan"("organizationId");

-- CreateIndex
CREATE INDEX "ExamRoomPlan_roomId_startsAt_idx" ON "ExamRoomPlan"("roomId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExamRoomPlan_evaluationId_roomId_key" ON "ExamRoomPlan"("evaluationId", "roomId");

-- CreateIndex
CREATE INDEX "ExamSeat_organizationId_idx" ON "ExamSeat"("organizationId");

-- CreateIndex
CREATE INDEX "ExamSeat_studentId_idx" ON "ExamSeat"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSeat_planId_seatNumber_key" ON "ExamSeat"("planId", "seatNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSeat_planId_studentId_key" ON "ExamSeat"("planId", "studentId");

-- CreateIndex
CREATE INDEX "ExamSupervisor_organizationId_idx" ON "ExamSupervisor"("organizationId");

-- CreateIndex
CREATE INDEX "ExamSupervisor_userId_idx" ON "ExamSupervisor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSupervisor_planId_userId_key" ON "ExamSupervisor"("planId", "userId");

-- CreateIndex
CREATE INDEX "ExamIncident_organizationId_idx" ON "ExamIncident"("organizationId");

-- CreateIndex
CREATE INDEX "ExamIncident_planId_idx" ON "ExamIncident"("planId");

-- AddForeignKey
ALTER TABLE "ExamRoomPlan" ADD CONSTRAINT "ExamRoomPlan_evaluationId_fkey" FOREIGN KEY ("evaluationId") REFERENCES "Evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamRoomPlan" ADD CONSTRAINT "ExamRoomPlan_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSeat" ADD CONSTRAINT "ExamSeat_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExamRoomPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSeat" ADD CONSTRAINT "ExamSeat_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSupervisor" ADD CONSTRAINT "ExamSupervisor_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExamRoomPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSupervisor" ADD CONSTRAINT "ExamSupervisor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamIncident" ADD CONSTRAINT "ExamIncident_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ExamRoomPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamIncident" ADD CONSTRAINT "ExamIncident_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamIncident" ADD CONSTRAINT "ExamIncident_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

