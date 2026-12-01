-- AlterTable
ALTER TABLE "ColorPreset" ADD COLUMN     "coverage" DOUBLE PRECISION,
ADD COLUMN     "fitScore" DOUBLE PRECISION,
ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'HALD',
ADD COLUMN     "sourceType" TEXT,
ADD COLUMN     "warnings" TEXT;

-- CreateTable
CREATE TABLE "ColorPresetPair" (
    "id" TEXT NOT NULL,
    "presetId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "beforeKey" TEXT NOT NULL,
    "afterKey" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ColorPresetPair_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ColorPresetPair_presetId_idx" ON "ColorPresetPair"("presetId");

-- AddForeignKey
ALTER TABLE "ColorPresetPair" ADD CONSTRAINT "ColorPresetPair_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "ColorPreset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

