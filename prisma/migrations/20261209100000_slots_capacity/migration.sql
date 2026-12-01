-- AlterTable
ALTER TABLE "AddOn" ADD COLUMN     "maxQty" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "unitLabel" TEXT;

-- AlterTable
ALTER TABLE "City" ADD COLUMN     "closeTime" TEXT NOT NULL DEFAULT '18:00',
ADD COLUMN     "openTime" TEXT NOT NULL DEFAULT '07:00',
ADD COLUMN     "slotStepMin" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "serviceCityIds" TEXT[],
ADD COLUMN     "takesSessions" BOOLEAN NOT NULL DEFAULT false;


-- Data: user dengan role Fotografer otomatis menerima sesi.
UPDATE "User" u SET "takesSessions" = true
WHERE EXISTS (SELECT 1 FROM "UserRole" ur JOIN "Role" r ON r.id = ur."roleId" WHERE ur."userId" = u.id AND r.key = 'photographer');
