-- CreateTable
CREATE TABLE "JuryMember" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "isPresident" BOOLEAN NOT NULL DEFAULT false,
    "present" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "JuryMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JuryMember_organizationId_idx" ON "JuryMember"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "JuryMember_periodId_programId_userId_key" ON "JuryMember"("periodId", "programId", "userId");

-- AddForeignKey
ALTER TABLE "JuryMember" ADD CONSTRAINT "JuryMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

