// Akun & data DEMO untuk mencoba alur Owner, Fotografer, dan Klien.
//
//   npm run db:demo          → buat / segarkan data demo (aman diulang)
//   npm run db:demo:clean    → hapus semua data demo
//
// Password demo: env DEMO_PASSWORD, atau dibuat acak dan dicetak sekali di layar.
// Semua data demo bertanda: email @demo.fazt.photo dan nama klien diawali "[DEMO]".
// Disarankan di server staging. Di produksi, jalankan --clean setelah selesai mencoba.
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { storage } from "../src/lib/storage";
import { quote } from "../src/lib/pricing";
import { bookingCode, galleryToken } from "../src/lib/util";

const db = new PrismaClient();
const DOMAIN = "demo.fazt.photo";
const TAG = "[DEMO]";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

async function clean() {
  const bookings = await db.booking.findMany({
    where: { client: { OR: [{ name: { startsWith: TAG } }, { email: { endsWith: `@${DOMAIN}` } }] } },
    include: { gallery: { include: { photos: true } } },
  });
  for (const b of bookings) {
    for (const p of b.gallery?.photos ?? []) {
      await Promise.all([p.originalKey, p.webKey, p.thumbKey].map((k) => storage().remove(k).catch(() => {})));
    }
  }
  const ids = bookings.map((b) => b.id);
  await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
  await db.booking.deleteMany({ where: { id: { in: ids } } });
  await db.client.deleteMany({ where: { OR: [{ name: { startsWith: TAG } }, { email: { endsWith: `@${DOMAIN}` } }] } });
  const users = await db.user.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, select: { id: true } });
  await db.auditLog.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await db.payment.updateMany({ where: { recordedById: { in: users.map((u) => u.id) } }, data: { recordedById: null } });
  await db.booking.updateMany({ where: { checkedInById: { in: users.map((u) => u.id) } }, data: { checkedInById: null } });
  await db.user.deleteMany({ where: { email: { endsWith: `@${DOMAIN}` } } });
  return { bookings: bookings.length, users: users.length };
}

async function demoPhoto(i: number, total: number): Promise<Buffer> {
  // Gambar contoh bernuansa brand (bukan foto asli).
  const hues = ["#0200A9", "#1B3B8F", "#3A2C7A", "#0F5C8C", "#2A1F6B", "#004E7A", "#3B3FB5", "#122E6E"];
  const w = i % 3 === 2 ? 1600 : 2400;
  const h = i % 3 === 2 ? 2400 : 1600;
  const c = hues[i % hues.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#F4F3EF"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${w * 0.7}" cy="${h * 0.35}" r="${Math.min(w, h) * 0.18}" fill="#FFFFFF" fill-opacity="0.25"/>
    <text x="50%" y="52%" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${Math.min(w, h) * 0.12}" fill="#FFFFFF">FAZT DEMO</text>
    <text x="50%" y="62%" text-anchor="middle" font-family="Arial, sans-serif" font-size="${Math.min(w, h) * 0.05}" fill="#FFFFFF">Foto ${i + 1} / ${total}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

async function upsertUser(email: string, name: string, password: string, roleKey: string, cityId: string | null) {
  const role = await db.role.findUniqueOrThrow({ where: { key: roleKey } });
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.user.upsert({
    where: { email },
    update: { passwordHash, active: true, name },
    create: { email, name, passwordHash },
  });
  const has = await db.userRole.findFirst({ where: { userId: user.id, roleId: role.id, cityId } });
  if (!has) await db.userRole.create({ data: { userId: user.id, roleId: role.id, cityId } });
  return user;
}

async function makeBooking(opts: {
  cityId: string;
  packageName: string;
  serviceSlug: string;
  clientId: string;
  photographerId?: string;
  consent?: boolean;
  startAt: Date;
  location: string;
  paid: "none" | "dp" | "full";
}) {
  const city = await db.city.findUniqueOrThrow({ where: { id: opts.cityId } });
  const pkg = await db.package.findFirstOrThrow({
    where: { name: opts.packageName, service: { slug: opts.serviceSlug } },
    include: { service: true, prices: { where: { cityId: city.id } } },
  });
  if (!pkg.prices[0]) throw new Error(`Paket ${opts.packageName} belum punya harga di ${city.name}`);
  const price = pkg.prices[0].amount;
  const q = quote(
    [price],
    { enabled: city.taxEnabled, name: city.taxName, rateBp: city.taxRateBp, inclusive: city.pricesIncludeTax },
    city.depositPercent,
  );
  const paidAmount = opts.paid === "full" ? q.total : opts.paid === "dp" ? q.depositAmount : 0;
  return db.booking.create({
    data: {
      code: bookingCode(),
      cityId: city.id,
      clientId: opts.clientId,
      photographerId: opts.photographerId ?? null,
      portfolioConsent: opts.consent ?? false,
      packageId: pkg.id,
      startAt: opts.startAt,
      endAt: new Date(opts.startAt.getTime() + pkg.durationMin * 60_000),
      location: opts.location,
      subtotal: q.subtotal,
      taxName: q.taxName,
      taxRateBp: q.taxRateBp,
      taxInclusive: q.taxInclusive,
      taxAmount: q.taxAmount,
      total: q.total,
      depositAmount: q.depositAmount,
      paidAmount,
      confirmedAt: opts.paid === "none" ? null : new Date(),
      status: opts.paid === "none" ? "PENDING_DP" : "CONFIRMED",
      items: { create: { kind: "PACKAGE", refId: pkg.id, name: `${pkg.service.name} · ${pkg.name}`, qty: 1, unitPrice: price, amount: price } },
      payments:
        paidAmount > 0
          ? { create: { kind: opts.paid === "full" ? "PELUNASAN" : "DP", amount: paidAmount, method: "transfer", note: "data demo" } }
          : undefined,
      gallery: { create: { token: galleryToken() } },
    },
    include: { gallery: true },
  });
}

async function main() {
  const removed = await clean();
  if (process.argv.includes("--clean")) {
    console.log(`Data demo dihapus: ${removed.bookings} booking, ${removed.users} akun.`);
    return;
  }

  const city = await db.city.findUnique({ where: { slug: "manado" } });
  if (!city) throw new Error("Kota Manado belum ada. Jalankan `npm run db:seed` dulu.");
  const password = process.env.DEMO_PASSWORD || randomBytes(9).toString("base64url");
  if (password.length < 10) throw new Error("DEMO_PASSWORD minimal 10 karakter");

  await upsertUser(`owner@${DOMAIN}`, "Demo Owner", password, "owner", null);
  const fotografer = await upsertUser(`fotografer@${DOMAIN}`, "Demo Fotografer", password, "photographer", city.id);
  const klien = await db.client.create({
    data: {
      name: `${TAG} Keluarga Wenas`,
      phone: "081200000001",
      email: `klien@${DOMAIN}`,
      passwordHash: await bcrypt.hash(password, 12),
    },
  });

  const now = Date.now();
  // 1) Sesi dengan QR check-in aktif: DP lunas, sesi 1 jam lagi, sudah ditugaskan ke fotografer demo.
  const checkin = await makeBooking({
    cityId: city.id, serviceSlug: "family-wisuda", packageName: "1 jam", clientId: klien.id, photographerId: fotografer.id,
    startAt: new Date(now + 60 * 60_000), location: "Taman Kesatuan Bangsa, Manado", paid: "dp",
  });
  // 2) Dua sesi lama yang galerinya sudah terbit → tampil sebagai dua folder di akun klien.
  const galA = await publishedSession(city.id, klien.id, fotografer.id, "couple-event", "1 jam", 26, 8, 0, true);
  const galB = await publishedSession(city.id, klien.id, fotografer.id, "family-wisuda", "30 menit", 24 * 40, 6, 3, false);
  // 3) Sesi baru, belum DP.
  const pending = await makeBooking({
    cityId: city.id, serviceSlug: "personal", packageName: "Personal 30 menit", clientId: klien.id,
    startAt: new Date(now + 3 * 86_400_000), location: "Kampus Unsrat", paid: "none",
  });

  console.log(`
════════ AKUN DEMO FAZT ════════
Password semua akun demo: ${password}${process.env.DEMO_PASSWORD ? "  (dari DEMO_PASSWORD)" : "  (acak, simpan sekarang)"}

Owner platform  : ${APP_URL}/admin/login   → owner@${DOMAIN}
Fotografer      : ${APP_URL}/admin/login   → fotografer@${DOMAIN}  (masuk ke portal fotografer)
Klien           : ${APP_URL}/masuk         → klien@${DOMAIN}

Yang bisa dicoba:
  • Akun klien: 2 folder galeri + 2 sesi mendatang
  • QR check-in aktif : ${APP_URL}/b/${checkin.code}  (buka di HP klien, scan dari menu Scan QR fotografer)
  • Galeri terbit     : ${APP_URL}/g/${galA.token}
  • Belum DP          : ${APP_URL}/b/${pending.code}
  • Landing page      : ${APP_URL}/  (3 foto portfolio dari galeri yang diizinkan klien)

QR check-in aktif sampai ±7 jam ke depan. Jalankan ulang perintah ini untuk menyegarkan.
Hapus semua data demo: npm run db:demo:clean
════════════════════════════════
`);
  void galB;
}

/** Sesi yang sudah selesai dan galerinya terbit, lengkap dengan foto contoh. */
async function publishedSession(
  cityId: string,
  clientId: string,
  photographerId: string,
  serviceSlug: string,
  packageName: string,
  hoursAgo: number,
  count: number,
  palette: number,
  consent: boolean,
) {
  const now = Date.now();
  const b = await makeBooking({
    cityId, serviceSlug, packageName, clientId, photographerId, consent,
    startAt: new Date(now - hoursAgo * 3_600_000), location: "Pantai Malalayang", paid: "full",
  });
  const shotAt = new Date(now - (hoursAgo - 1) * 3_600_000);
  for (let i = 0; i < count; i++) {
    const buf = await demoPhoto(i + palette, count + palette);
    const id = `demo-${b.id}-${i}`;
    const prefix = `g/${b.gallery!.id}/${id}`;
    const web = await sharp(buf).resize({ width: 2048, height: 2048, fit: "inside" }).jpeg({ quality: 85 }).toBuffer({ resolveWithObject: true });
    const thumb = await sharp(buf).resize({ width: 600, height: 1200, fit: "inside" }).jpeg({ quality: 78 }).toBuffer();
    await storage().put(`${prefix}/original.jpg`, buf, "image/jpeg");
    await storage().put(`${prefix}/web.jpg`, web.data, "image/jpeg");
    await storage().put(`${prefix}/thumb.jpg`, thumb, "image/jpeg");
    await db.photo.create({
      data: {
        id, galleryId: b.gallery!.id, filename: `FAZT_DEMO_${String(i + 1).padStart(2, "0")}.jpg`,
        originalKey: `${prefix}/original.jpg`, webKey: `${prefix}/web.jpg`, thumbKey: `${prefix}/thumb.jpg`,
        width: web.info.width, height: web.info.height, bytes: buf.length, sort: i, loved: i === 1,
        portfolio: consent && i < 3,
      },
    });
  }
  await db.booking.update({
    where: { id: b.id },
    data: {
      status: "PUBLISHED", checkedInAt: new Date(shotAt.getTime() - 60 * 60_000), checkedOutAt: shotAt,
      checkoutBy: "CLIENT", shotAt, publishedAt: new Date(shotAt.getTime() + 18 * 3_600_000),
    },
  });
  return { code: b.code, token: b.gallery!.token };
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
