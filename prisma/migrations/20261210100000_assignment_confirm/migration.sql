-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "photographerAskedAt" TIMESTAMP(3),
ADD COLUMN     "photographerRespondedAt" TIMESTAMP(3),
ADD COLUMN     "photographerStatus" TEXT;

-- CreateTable
CREATE TABLE "AssignmentDecline" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentDecline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AssignmentDecline_bookingId_userId_key" ON "AssignmentDecline"("bookingId", "userId");

-- AddForeignKey
ALTER TABLE "AssignmentDecline" ADD CONSTRAINT "AssignmentDecline_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Penugasan lama dianggap sudah diterima.
UPDATE "Booking" SET "photographerStatus" = 'ACCEPTED' WHERE "photographerId" IS NOT NULL;
