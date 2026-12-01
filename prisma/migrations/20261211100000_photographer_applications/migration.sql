-- CreateTable
CREATE TABLE "PhotographerApplication" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "cityId" TEXT,
    "cityOther" TEXT,
    "instagram" TEXT,
    "portfolioUrl" TEXT,
    "gear" TEXT NOT NULL,
    "experience" TEXT NOT NULL,
    "availability" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "interviewAt" TIMESTAMP(3),
    "meetingUrl" TEXT,
    "notes" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotographerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhotographerApplication_status_createdAt_idx" ON "PhotographerApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PhotographerApplication_email_idx" ON "PhotographerApplication"("email");

-- AddForeignKey
ALTER TABLE "PhotographerApplication" ADD CONSTRAINT "PhotographerApplication_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

