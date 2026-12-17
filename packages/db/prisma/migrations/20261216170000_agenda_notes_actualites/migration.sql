-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'GENERAL',
ADD COLUMN "tags" TEXT[];

-- CreateTable
CREATE TABLE "AnnouncementInterest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnnouncementInterest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaNote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AgendaNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnnouncementInterest_organizationId_idx" ON "AnnouncementInterest"("organizationId");
CREATE UNIQUE INDEX "AnnouncementInterest_announcementId_userId_key" ON "AnnouncementInterest"("announcementId", "userId");
CREATE INDEX "AgendaNote_organizationId_userId_day_idx" ON "AgendaNote"("organizationId", "userId", "day");

-- AddForeignKey
ALTER TABLE "AnnouncementInterest" ADD CONSTRAINT "AnnouncementInterest_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementInterest" ADD CONSTRAINT "AnnouncementInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgendaNote" ADD CONSTRAINT "AgendaNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
