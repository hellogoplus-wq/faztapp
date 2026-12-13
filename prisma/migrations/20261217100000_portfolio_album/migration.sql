-- AlterTable
ALTER TABLE "PortfolioItem" ADD COLUMN     "albumId" TEXT,
ADD COLUMN     "filename" TEXT,
ADD COLUMN     "origKey" TEXT;

-- CreateTable
CREATE TABLE "PortfolioAlbum" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "story" TEXT,
    "i18n" JSONB,
    "serviceId" TEXT,
    "cityId" TEXT,
    "coverId" TEXT,
    "eventDate" TIMESTAMP(3),
    "featured" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "downloadHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioAlbum_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioAlbum_slug_key" ON "PortfolioAlbum"("slug");

-- CreateIndex
CREATE INDEX "PortfolioItem_albumId_sort_idx" ON "PortfolioItem"("albumId", "sort");

-- AddForeignKey
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "PortfolioAlbum"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioAlbum" ADD CONSTRAINT "PortfolioAlbum_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioAlbum" ADD CONSTRAINT "PortfolioAlbum_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

