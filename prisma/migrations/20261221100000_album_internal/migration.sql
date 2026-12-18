-- AlterTable
ALTER TABLE "PortfolioAlbum" ADD COLUMN     "internal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "viewHash" TEXT;
