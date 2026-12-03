
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "locale" TEXT NOT NULL DEFAULT 'id';

-- AlterTable
ALTER TABLE "City" ADD COLUMN     "i18n" JSONB;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "locale" TEXT NOT NULL DEFAULT 'id';

-- AlterTable
ALTER TABLE "Faq" ADD COLUMN     "i18n" JSONB;

-- AlterTable
ALTER TABLE "Promo" ADD COLUMN     "i18n" JSONB;

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "i18n" JSONB;

