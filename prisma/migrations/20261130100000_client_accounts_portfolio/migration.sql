-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "photographerId" TEXT,
ADD COLUMN     "portfolioConsent" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT;

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "portfolio" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Booking_photographerId_startAt_idx" ON "Booking"("photographerId", "startAt");

-- Data lama: setiap booking dulu membuat Client baru, jadi email bisa dobel.
-- Rapikan email, lalu sisakan email hanya di data klien terbaru agar index unik bisa dibuat.
UPDATE "Client" SET "email" = NULLIF(lower(trim("email")), '') WHERE "email" IS NOT NULL;
UPDATE "Client" SET "email" = NULL
WHERE "email" IS NOT NULL
  AND "id" NOT IN (SELECT DISTINCT ON ("email") "id" FROM "Client" WHERE "email" IS NOT NULL ORDER BY "email", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Client_email_key" ON "Client"("email");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_photographerId_fkey" FOREIGN KEY ("photographerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
