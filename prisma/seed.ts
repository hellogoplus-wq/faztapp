// Data awal: kota Manado, layanan & harga dari pricelist Fazt, role bawaan, akun Owner.
// Aman dijalankan berulang (upsert).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES } from "../src/lib/permissions";

const db = new PrismaClient();

const CATALOG: {
  slug: string;
  name: string;
  description: string;
  packages: { name: string; durationMin: number; maxPeople?: number; price: number }[];
}[] = [
  {
    slug: "personal",
    name: "Personal / Portrait",
    description: "Foto personal branding, portrait, atau profil.",
    packages: [{ name: "Personal 30 menit", durationMin: 30, price: 360_000 }],
  },
  {
    slug: "family-wisuda",
    name: "Family & Wisuda",
    description: "Foto keluarga atau wisuda, maks. 6 orang.",
    packages: [
      { name: "30 menit", durationMin: 30, maxPeople: 6, price: 480_000 },
      { name: "1 jam", durationMin: 60, maxPeople: 6, price: 830_000 },
      { name: "1,5 jam", durationMin: 90, maxPeople: 6, price: 1_180_000 },
      { name: "2 jam", durationMin: 120, maxPeople: 6, price: 1_480_000 },
    ],
  },
  {
    slug: "couple-event",
    name: "Couple & Event",
    description: "Foto pasangan, prewedding santai, atau dokumentasi acara.",
    packages: [
      { name: "1 jam", durationMin: 60, price: 630_000 },
      { name: "2 jam", durationMin: 120, price: 1_130_000 },
      { name: "3 jam", durationMin: 180, price: 1_580_000 },
      { name: "4 jam", durationMin: 240, price: 1_980_000 },
      { name: "6 jam", durationMin: 360, price: 2_780_000 },
      { name: "8 jam", durationMin: 480, price: 3_480_000 },
    ],
  },
];

async function main() {
  const manado = await db.city.upsert({
    where: { slug: "manado" },
    update: {},
    create: {
      slug: "manado",
      name: "Manado",
      timezone: "Asia/Makassar",
      depositPercent: 50,
      bufferMinutes: 60,
      taxEnabled: false,
      pricesIncludeTax: true,
      paymentInstructions: "Transfer DP ke rekening yang dikirim admin via WhatsApp, lalu kirim bukti transfer.",
    },
  });

  // Titik pusat Kota Manado untuk fitur "kota terdekat" (hanya diisi bila masih kosong).
  if (manado.latitude == null) {
    await db.city.update({ where: { id: manado.id }, data: { latitude: 1.4748, longitude: 124.8421 } });
  }

  for (const [i, s] of CATALOG.entries()) {
    const service = await db.service.upsert({
      where: { slug: s.slug },
      update: {},
      create: { slug: s.slug, name: s.name, description: s.description, sort: i },
    });
    for (const [j, p] of s.packages.entries()) {
      let pkg = await db.package.findFirst({ where: { serviceId: service.id, name: p.name } });
      pkg ??= await db.package.create({
        data: { serviceId: service.id, name: p.name, durationMin: p.durationMin, maxPeople: p.maxPeople, sort: j },
      });
      await db.price.upsert({
        where: { cityId_packageId: { cityId: manado.id, packageId: pkg.id } },
        update: {},
        create: { cityId: manado.id, packageId: pkg.id, amount: p.price },
      });
    }
  }

  // Add-on tanpa harga: diisi Owner di panel (tidak tampil ke klien sebelum ada harga).
  if (!(await db.addOn.findFirst({ where: { name: "Lokasi kedua" } }))) {
    await db.addOn.create({
      data: { name: "Lokasi kedua", description: "Pindah ke lokasi kedua dalam satu sesi." },
    });
  }

  if (!(await db.addOn.findFirst({ where: { extraMinutes: 30 } }))) {
    await db.addOn.create({
      data: { name: "Extra 30 menit", description: "Tambah waktu saat sesi berakhir.", extraMinutes: 30, sort: 1 },
    });
  }

  // FAQ awal (hanya jika belum ada). Isi bisa diubah dari menu FAQ di panel admin.
  if ((await db.faq.count()) === 0) {
    const faqs: [string, string][] = [
      ["Kapan foto saya siap?", "Galeri foto siap paling lambat 24 jam setelah sesi selesai. Semua foto sudah di-tone dengan warna khas Fazt style."],
      ["Berapa DP yang harus dibayar?", "DP 50% dari total untuk mengunci jadwal. Sisanya dilunasi sesuai info di halaman booking kamu."],
      ["Apakah bisa foto di lebih dari satu lokasi?", "Satu sesi untuk satu lokasi, karena waktu perjalanan di kota memakan waktu sesi. Lokasi kedua dikenakan biaya tambahan."],
      ["Bagaimana cara check-in saat sesi?", "Buka halaman booking di HP kamu. QR check-in muncul mulai 2 jam sebelum jadwal. Fotografer akan scan QR itu, dan waktu sesi dihitung sejak di-scan."],
      ["Bisa tambah waktu saat sesi?", "Bisa. Saat waktu sesi habis, kamu akan mendapat pilihan tambah waktu di HP, selama jadwal berikutnya masih kosong."],
      ["Bagaimana cara download foto?", "Masuk ke akun kamu, buka folder galeri sesi, lalu download satu per satu atau semua sekaligus (ZIP). Kamu juga bisa love, memilih, dan memberi komentar per foto."],
    ];
    await db.faq.createMany({ data: faqs.map(([question, answer], sort) => ({ question, answer, sort })) });
  }

  for (const r of DEFAULT_ROLES) {
    await db.role.upsert({
      where: { key: r.key },
      update: { permissions: r.permissions, system: true },
      create: { key: r.key, name: r.name, permissions: r.permissions, system: true },
    });
  }

  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const owner = await db.role.findUniqueOrThrow({ where: { key: "owner" } });
    const user = await db.user.upsert({
      where: { email },
      update: {},
      create: { email, name: "Owner", passwordHash: await bcrypt.hash(password, 12) },
    });
    const has = await db.userRole.findFirst({ where: { userId: user.id, roleId: owner.id, cityId: null } });
    if (!has) await db.userRole.create({ data: { userId: user.id, roleId: owner.id } });
    console.log(`Owner: ${email}`);
  } else {
    console.log("ADMIN_EMAIL/ADMIN_PASSWORD kosong: akun Owner tidak dibuat.");
  }
  console.log("Seed selesai.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
