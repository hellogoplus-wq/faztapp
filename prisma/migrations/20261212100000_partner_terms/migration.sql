
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "filesDeliveredAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN     "termsAcceptedIp" TEXT,
ADD COLUMN     "termsVersion" TEXT;


-- Isi waktu penyerahan file untuk sesi lama yang sudah punya foto / RAW / link.
UPDATE "Booking" b SET "filesDeliveredAt" = COALESCE(
  (SELECT min(r."createdAt") FROM "RawFile" r WHERE r."bookingId" = b.id),
  (SELECT min(p."createdAt") FROM "Photo" p JOIN "Gallery" g ON g.id = p."galleryId" WHERE g."bookingId" = b.id),
  CASE WHEN b."rawLink" IS NOT NULL THEN b."updatedAt" END
) WHERE b."filesDeliveredAt" IS NULL;
