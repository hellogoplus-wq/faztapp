-- Rate shoot only (Rupiah) yang diajukan fotografer untuk 30, 60, dan 120 menit.
ALTER TABLE "User" ADD COLUMN     "shootRate30" INTEGER,
ADD COLUMN     "shootRate60" INTEGER,
ADD COLUMN     "shootRate120" INTEGER;

ALTER TABLE "PhotographerApplication" ADD COLUMN     "shootRate30" INTEGER,
ADD COLUMN     "shootRate60" INTEGER,
ADD COLUMN     "shootRate120" INTEGER;
