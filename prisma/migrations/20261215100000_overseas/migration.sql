
-- AlterTable
ALTER TABLE "City" ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'Indonesia',
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'IDR',
ADD COLUMN     "deliveryDays" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "serviceNote" TEXT;

-- AlterTable
ALTER TABLE "Price" ADD COLUMN     "foreignAmount" INTEGER;


-- ───── Data: layanan Overseas + 18 kota luar negeri (harga USD, ditagih Rupiah kurs awal Rp16500/USD) ─────
-- Aman dijalankan ulang: data yang sudah ada tidak ditimpa.
INSERT INTO "Service" (id, slug, name, description, active, sort)
VALUES ('svc-overseas', 'overseas', 'Overseas Photo Session', 'Sesi foto bersama fotografer Fazt di luar negeri. Semua foto high-res di-tone Fazt style, dikirim dalam 7 hari kerja.', true, 90)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Package" (id, "serviceId", name, "durationMin", active, sort)
SELECT 'pkg-ovs-1h', s.id, '1 jam', 60, true, 1 FROM "Service" s WHERE s.slug = 'overseas'
ON CONFLICT (id) DO NOTHING;
INSERT INTO "Package" (id, "serviceId", name, "durationMin", active, sort)
SELECT 'pkg-ovs-2h', s.id, '2 jam', 120, true, 2 FROM "Service" s WHERE s.slug = 'overseas'
ON CONFLICT (id) DO NOTHING;

INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-seoul', 'seoul', 'Seoul', 'Asia/Seoul', true, 37.5665, 126.978, 'Korea Selatan', 'Korea Selatan', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-seoul-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'seoul' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-seoul-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'seoul' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-jeju', 'jeju', 'Jeju', 'Asia/Seoul', true, 33.4996, 126.5312, 'Korea Selatan', 'Korea Selatan', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-jeju-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'jeju' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-jeju-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'jeju' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-kyoto', 'kyoto', 'Kyoto', 'Asia/Tokyo', true, 35.0116, 135.7681, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-kyoto-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'kyoto' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-kyoto-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'kyoto' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-tokyo', 'tokyo', 'Tokyo', 'Asia/Tokyo', true, 35.6762, 139.6503, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-tokyo-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'tokyo' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-tokyo-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'tokyo' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-osaka', 'osaka', 'Osaka', 'Asia/Tokyo', true, 34.6937, 135.5023, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-osaka-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'osaka' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-osaka-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'osaka' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-sydney', 'sydney', 'Sydney', 'Australia/Sydney', true, -33.8688, 151.2093, 'Australia', 'Australia', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-sydney-1h', c.id, p.id, 4620000, 280, true, now() FROM "City" c, "Package" p WHERE c.slug = 'sydney' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-sydney-2h', c.id, p.id, 7425000, 450, true, now() FROM "City" c, "Package" p WHERE c.slug = 'sydney' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-bangkok', 'bangkok', 'Bangkok', 'Asia/Bangkok', true, 13.7563, 100.5018, 'Thailand', 'Thailand', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-bangkok-1h', c.id, p.id, 4125000, 250, true, now() FROM "City" c, "Package" p WHERE c.slug = 'bangkok' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-bangkok-2h', c.id, p.id, 6600000, 400, true, now() FROM "City" c, "Package" p WHERE c.slug = 'bangkok' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-singapore', 'singapore', 'Singapore', 'Asia/Singapore', true, 1.3521, 103.8198, 'Singapura', 'Singapura', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-singapore-1h', c.id, p.id, 4125000, 250, true, now() FROM "City" c, "Package" p WHERE c.slug = 'singapore' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-singapore-2h', c.id, p.id, 6600000, 400, true, now() FROM "City" c, "Package" p WHERE c.slug = 'singapore' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-taiwan', 'taiwan', 'Taiwan', 'Asia/Taipei', true, 25.033, 121.5654, 'Taiwan', 'Taiwan', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-taiwan-1h', c.id, p.id, 4125000, 250, true, now() FROM "City" c, "Package" p WHERE c.slug = 'taiwan' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-taiwan-2h', c.id, p.id, 6600000, 400, true, now() FROM "City" c, "Package" p WHERE c.slug = 'taiwan' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-new-york', 'new-york', 'New York', 'America/New_York', true, 40.7128, -74.006, 'Amerika Serikat', 'Amerika Serikat', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-new-york-1h', c.id, p.id, 4950000, 300, true, now() FROM "City" c, "Package" p WHERE c.slug = 'new-york' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-new-york-2h', c.id, p.id, 7920000, 480, true, now() FROM "City" c, "Package" p WHERE c.slug = 'new-york' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-paris', 'paris', 'Paris', 'Europe/Paris', true, 48.8566, 2.3522, 'Prancis', 'Prancis', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-paris-1h', c.id, p.id, 4950000, 300, true, now() FROM "City" c, "Package" p WHERE c.slug = 'paris' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-paris-2h', c.id, p.id, 7920000, 480, true, now() FROM "City" c, "Package" p WHERE c.slug = 'paris' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-cologne', 'cologne', 'Cologne', 'Europe/Berlin', true, 50.9375, 6.9603, 'Jerman', 'Jerman', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-cologne-1h', c.id, p.id, 4950000, 300, true, now() FROM "City" c, "Package" p WHERE c.slug = 'cologne' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-cologne-2h', c.id, p.id, 7920000, 480, true, now() FROM "City" c, "Package" p WHERE c.slug = 'cologne' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-vancouver', 'vancouver', 'Vancouver', 'America/Vancouver', true, 49.2827, -123.1207, 'Kanada', 'Kanada', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-vancouver-1h', c.id, p.id, 4950000, 300, true, now() FROM "City" c, "Package" p WHERE c.slug = 'vancouver' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-vancouver-2h', c.id, p.id, 7920000, 480, true, now() FROM "City" c, "Package" p WHERE c.slug = 'vancouver' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-sapporo', 'sapporo', 'Sapporo', 'Asia/Tokyo', true, 43.0618, 141.3545, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-sapporo-1h', c.id, p.id, 4950000, 300, true, now() FROM "City" c, "Package" p WHERE c.slug = 'sapporo' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-sapporo-2h', c.id, p.id, 7920000, 480, true, now() FROM "City" c, "Package" p WHERE c.slug = 'sapporo' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-niseko', 'niseko', 'Niseko', 'Asia/Tokyo', true, 42.8048, 140.6874, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-niseko-1h', c.id, p.id, 8250000, 500, true, now() FROM "City" c, "Package" p WHERE c.slug = 'niseko' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-niseko-2h', c.id, p.id, 11550000, 700, true, now() FROM "City" c, "Package" p WHERE c.slug = 'niseko' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-tomamu', 'tomamu', 'Tomamu', 'Asia/Tokyo', true, 43.0607, 142.6386, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-tomamu-1h', c.id, p.id, 8250000, 500, true, now() FROM "City" c, "Package" p WHERE c.slug = 'tomamu' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-tomamu-2h', c.id, p.id, 11550000, 700, true, now() FROM "City" c, "Package" p WHERE c.slug = 'tomamu' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-furano', 'furano', 'Furano', 'Asia/Tokyo', true, 43.342, 142.3832, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-furano-1h', c.id, p.id, 8250000, 500, true, now() FROM "City" c, "Package" p WHERE c.slug = 'furano' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-furano-2h', c.id, p.id, 11550000, 700, true, now() FROM "City" c, "Package" p WHERE c.slug = 'furano' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "City" (id, slug, name, timezone, active, latitude, longitude, province, country, currency, "deliveryDays", "serviceNote", "depositPercent", "updatedAt")
VALUES ('city-ovs-biei', 'biei', 'Biei', 'Asia/Tokyo', true, 43.5883, 142.4669, 'Jepang', 'Jepang', 'USD', 7, 'Klien menanggung biaya tambahan selama sesi foto (tiket masuk museum/atraksi, tiket ferry, transportasi, makan, dll.), termasuk untuk fotografer.', 50, now())
ON CONFLICT (slug) DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-biei-1h', c.id, p.id, 8250000, 500, true, now() FROM "City" c, "Package" p WHERE c.slug = 'biei' AND p.id = 'pkg-ovs-1h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
INSERT INTO "Price" (id, "cityId", "packageId", amount, "foreignAmount", active, "updatedAt")
SELECT 'prc-ovs-biei-2h', c.id, p.id, 11550000, 700, true, now() FROM "City" c, "Package" p WHERE c.slug = 'biei' AND p.id = 'pkg-ovs-2h'
ON CONFLICT ("cityId", "packageId") DO NOTHING;
