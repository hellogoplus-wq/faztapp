-- CreateTable
CREATE TABLE "PhotographerRate" (
    "id" TEXT NOT NULL,
    "cityId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "userId" TEXT,
    "type" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "addonPercent" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotographerRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhotographerRate_userId_idx" ON "PhotographerRate"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PhotographerRate_cityId_packageId_userId_key" ON "PhotographerRate"("cityId", "packageId", "userId");

-- AddForeignKey
ALTER TABLE "PhotographerRate" ADD CONSTRAINT "PhotographerRate_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotographerRate" ADD CONSTRAINT "PhotographerRate_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotographerRate" ADD CONSTRAINT "PhotographerRate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rate cabang (userId kosong) juga unik per kota + paket (NULL tidak dianggap sama oleh indeks unik biasa).
CREATE UNIQUE INDEX "PhotographerRate_branch_key" ON "PhotographerRate"("cityId", "packageId") WHERE "userId" IS NULL;
