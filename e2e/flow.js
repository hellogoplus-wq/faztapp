// Uji alur lengkap Fazt WebApp di browser (Playwright).
// Jalankan terhadap server dev/staging, JANGAN produksi (membuat booking & user uji):
//   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... node e2e/flow.js
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
// Menggeser waktu di database untuk mensimulasikan jalannya sesi (khusus lingkungan uji).
const sql = (q) => execSync(`psql "${DB}" -qtAc ${JSON.stringify(q)}`).toString().trim();

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const DIR = path.dirname(__filename);
const OUT = path.join(DIR, "output");
fs.mkdirSync(path.join(OUT, "photos"), { recursive: true });
let PHOTOS = [];
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
const seen = (loc) => loc.first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};

// Tanggal besok + n hari, format YYYY-MM-DD
const OFF = 10 + Math.floor(Math.random() * 300);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);

async function book(page, { date, time, pkgText }) {
  await page.goto(`${BASE}/kota/manado`);
  await page.locator(".pkg", { hasText: pkgText }).first().getByRole("link", { name: "Booking" }).click();
  await page.fill("#date", date);
  await page.fill("#time", time);
  await page.fill("#location", "Pantai Malalayang");
  await page.fill("#people", "4");
  await page.fill("#name", "Keluarga Uji");
  await page.fill("#phone", "081234567890");
  await Promise.all([
    page.waitForURL(/\/b\/FZ-/, { timeout: 8000 }).catch(() => {}),
    page.click("button[type=submit]"),
  ]);
  await page.waitForLoadState("networkidle");
}

async function makePhotos() {
  const sharp = require("sharp");
  const cols = [[200, 120, 80], [60, 90, 160], [230, 200, 150], [90, 140, 90], [180, 80, 110]];
  PHOTOS = await Promise.all(
    cols.map(async (c, i) => {
      const f = path.join(OUT, "photos", `IMG_${10 + i}.jpg`);
      await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: c[0], g: c[1], b: c[2] } } }).jpeg().toFile(f);
      return f;
    }),
  );
}

(async () => {
  await makePhotos();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Situs publik
  await page.goto(BASE);
  ok((await page.textContent("h1")).includes("Fazt jadinya"), "beranda tampil");
  await shot(page, "01-home");
  await page.click("text=Manado");
  await page.waitForURL(`${BASE}/kota/manado`);
  ok((await page.locator(".grid .pkg").count()) === 11, "11 paket Manado tampil");
  ok(await seen(page.locator("text=Rp480.000")), "harga Rp480.000 tampil");
  await shot(page, "02-kota");

  // 2. Booking
  await book(page, { date: day(3), time: "09:00", pkgText: "1 jam" });
  ok(page.url().includes("/b/FZ-"), "booking dibuat, redirect ke halaman status");
  const code = page.url().split("/b/")[1];
  ok(await seen(page.locator("text=Menunggu DP")), "status Menunggu DP");
  await shot(page, "03-status");

  // 3. Bentrok jadwal: jam 10:00 di hari yang sama (sesi 1 jam + jeda 60 menit) harus ditolak
  await book(page, { date: day(3), time: "10:00", pkgText: "30 menit" });
  ok(await seen(page.locator("text=Jadwal itu sudah terisi")), "bentrok jadwal ditolak");
  await book(page, { date: day(3), time: "11:00", pkgText: "30 menit" });
  ok(page.url().includes("/b/FZ-"), "booking jam 11:00 (setelah jeda) diterima");
  const code2 = page.url().split("/b/")[1];

  // 4. Admin: login
  await page.goto(`${BASE}/admin`);
  ok(page.url().includes("/admin/login"), "admin terlindungi, diarahkan ke login");
  await page.fill("#email", ADMIN_EMAIL);
  await page.fill("#password", "salah-password");
  await page.click("button[type=submit]");
  ok(await seen(page.locator("text=Email atau password salah")), "password salah ditolak");
  await page.fill("#password", ADMIN_PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/admin`);
  ok(await seen(page.locator("h1", { hasText: "Dashboard" })), "login Owner berhasil");
  await shot(page, "04-dashboard");

  // 5. Booking detail: catat DP → Terkonfirmasi
  await page.goto(`${BASE}/admin/bookings?q=${code}`);
  await page.click(`text=${code}`);
  await page.click("text=Catat pembayaran");
  await page.waitForSelector("text=Pembayaran tercatat");
  await page.reload();
  ok(await seen(page.locator(".badge", { hasText: "Terkonfirmasi" })), "DP tercatat → Terkonfirmasi");

  const bookingUrl = page.url();

  // 6. CHECK-IN QR. Geser jadwal ke 30 menit lagi agar QR aktif (dibuka 2 jam sebelum).
  // Database uji: kosongkan jadwal lain di sekitar sekarang agar tes tidak terganggu sisa run sebelumnya.
  sql(`UPDATE "Booking" SET "startAt" = "startAt" - interval '400 days', "endAt" = "endAt" - interval '400 days' WHERE code NOT IN ('${code}', '${code2}') AND "startAt" < now() + interval '12 hours' AND "endAt" > now() - interval '12 hours'`);
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '30 minutes', "endAt" = now() + interval '90 minutes' WHERE code = '${code}'`);
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '10 hours', "endAt" = now() + interval '630 minutes' WHERE code = '${code2}'`);
  const client = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const cp = await client.newPage();
  cp.on("pageerror", (e) => errors.push(e.message));
  await cp.goto(`${BASE}/b/${code}`);
  ok(await seen(cp.locator(".qr svg")), "klien melihat QR check-in setelah DP");
  ok(await seen(cp.locator("text=/Berganti dalam \\d+ detik/")), "QR menampilkan hitung mundur 60 detik");
  const checkinUrl = await cp.locator(".qr").getAttribute("data-checkin-url");
  await shot(cp, "09-qr-klien");

  // QR palsu ditolak; QR asli → Mulai sesi
  await page.goto(`${BASE}/checkin/palsu.palsu`);
  ok(await seen(page.locator("text=QR tidak valid")), "QR palsu ditolak");
  await page.goto(checkinUrl.replace(/^https?:\/\/[^/]+/, BASE));
  await page.click("text=Mulai sesi sekarang");
  await page.waitForURL(/\/admin\/sesi\//);
  ok(await seen(page.locator("[data-phase=running] .timer")), "fotografer check-in → timer sesi berjalan");
  const sesiUrl = page.url();
  await shot(page, "10-sesi-fotografer");
  await page.goto(checkinUrl.replace(/^https?:\/\/[^/]+/, BASE));
  await page.waitForURL(/\/admin\/sesi\//);
  ok(true, "scan ulang QR yang sama aman (langsung ke layar sesi)");
  ok(await seen(cp.locator("[data-phase=running]")), "HP klien otomatis berubah ke timer sesi");

  // Harga tambah waktu (diisi Owner)
  await page.goto(`${BASE}/admin/harga`);
  await page.locator("tr", { hasText: "Extra 30 menit" }).locator("input").fill("200000");
  await page.click("text=Simpan harga Manado");
  await page.waitForSelector("text=Harga & pajak disimpan");

  // Waktu habis (simulasi: check-in 61 menit lalu, paket 1 jam)
  sql(`UPDATE "Booking" SET "checkedInAt" = now() - interval '61 minutes' WHERE code = '${code}'`);
  ok(await seen(cp.locator("[data-phase=ended]", { hasText: "Waktu sesi habis" })), "klien dapat notifikasi sesi berakhir");
  ok(await seen(cp.locator("text=Tambah 30 menit (Rp200.000)")), "opsi tambah 30 menit tampil dengan harga");
  await page.goto(sesiUrl);
  ok(await seen(page.locator("[data-phase=ended]", { hasText: "Menunggu klien memilih" })), "fotografer melihat sesi berakhir");
  await shot(cp, "11-sesi-berakhir-klien");

  // Tambah waktu bentrok dengan sesi berikutnya → ditolak
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '60 minutes', "endAt" = now() + interval '90 minutes' WHERE code = '${code2}'`);
  await cp.click("text=Tambah 30 menit");
  ok(await seen(cp.locator("text=bentrok dengan jadwal sesi berikutnya")), "tambah waktu yang bentrok ditolak");
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '10 hours', "endAt" = now() + interval '630 minutes' WHERE code = '${code2}'`);
  await cp.click("text=Tambah 30 menit");
  ok(await seen(cp.locator("[data-phase=running]", { hasText: "termasuk tambahan 30 menit" })), "tambah 30 menit berhasil, timer jalan lagi");
  ok(await seen(cp.locator("td", { hasText: "Rp1.030.000" })), "total naik: 830.000 + 200.000 = Rp1.030.000");

  // Habis lagi → klien pilih Selesai
  sql(`UPDATE "Booking" SET "checkedInAt" = now() - interval '91 minutes' WHERE code = '${code}'`);
  await cp.locator("button", { hasText: "Selesai, terima kasih" }).waitFor({ timeout: 10000 });
  await cp.click("text=Selesai, terima kasih");
  ok(await seen(cp.locator("[data-phase=done]", { hasText: "Galeri siap paling lambat" })), "klien selesai → info galeri ≤ 24 jam");
  await page.goto(sesiUrl);
  ok(await seen(page.locator("text=dikonfirmasi klien")), "fotografer melihat sesi diakhiri klien");
  await page.goto(bookingUrl);
  ok(await seen(page.locator(".badge", { hasText: "sisa" })), "SLA 24 jam berjalan sejak sesi selesai");

  // 7. Terbit tanpa foto ditolak
  page.once("dialog", (d) => d.accept());
  await page.click("text=Approve & terbitkan galeri");
  await page.waitForSelector("text=Upload foto dulu");
  ok(true, "terbit tanpa foto ditolak");

  // 8. Upload 5 foto
  await page.setInputFiles("input[type=file]", PHOTOS);
  await page.waitForSelector("text=5/5 terupload.", { timeout: 60000 });
  await page.waitForLoadState("networkidle");
  await page.reload();
  ok((await page.locator(".thumbs img").count()) === 5, "5 foto terupload & thumbnail tampil");
  const order = await page.locator(".thumbs img").evaluateAll((els) => els.map((e) => e.alt));
  ok(order.join(",") === "IMG_10.jpg,IMG_11.jpg,IMG_12.jpg,IMG_13.jpg,IMG_14.jpg", "urutan foto sesuai nama file");
  await shot(page, "05-booking-admin");

  // 9. Terbitkan
  page.once("dialog", (d) => d.accept());
  await page.click("text=Approve & terbitkan galeri");
  await page.waitForSelector("text=Tandai selesai");
  await page.reload();
  ok(await seen(page.locator(".badge", { hasText: "Galeri terbit" })), "galeri terbit");
  ok(await seen(page.locator(".badge", { hasText: "jam ✓" })), "SLA tercatat tepat waktu");
  const galleryHref = await page.locator("a", { hasText: "Buka galeri klien" }).getAttribute("href");

  // 10. Galeri klien (konteks baru = tanpa login)
  await cp.goto(BASE + galleryHref);
  ok((await cp.locator(".tile img").count()) === 5, "klien melihat 5 foto");
  await cp.waitForTimeout(500);
  await shot(cp, "06-galeri-hp");
  await cp.locator(".tile").first().click();
  await cp.click(".lightbox button:has-text('Love')");
  await cp.click(".lightbox button:has-text('Pilih')");
  await cp.fill("input[name=c]", "Tolong cerahkan sedikit ya");
  await cp.click("text=Kirim");
  await cp.waitForSelector("text=Tolong cerahkan sedikit ya");
  await shot(cp, "07-lightbox-hp");
  await cp.click("button[aria-label=Tutup]");
  ok(await seen(cp.locator("button", { hasText: "Favorit (1)" })), "love tersimpan");
  ok(await seen(cp.locator("button", { hasText: "Dipilih (1" })), "pilih tersimpan");
  await cp.reload();
  ok(await seen(cp.locator("button", { hasText: "Favorit (1)" })), "love bertahan setelah reload");

  // 11. Download ZIP semua & satu foto
  const zipRes = await cp.request.get(`${BASE}${galleryHref.replace("/g/", "/api/g/")}/zip`);
  const zip = await zipRes.body();
  ok(zipRes.ok() && zip.slice(0, 2).toString() === "PK", `ZIP valid (${(zip.length / 1024).toFixed(0)} KB)`);
  const entries = (zip.toString("latin1").match(/PK\x01\x02/g) || []).length;
  ok(entries === 5, "ZIP berisi 5 foto");
  const favZip = await cp.request.get(`${BASE}${galleryHref.replace("/g/", "/api/g/")}/zip?f=loved`);
  ok(((await favZip.body()).toString("latin1").match(/PK\x01\x02/g) || []).length === 1, "ZIP favorit berisi 1 foto");

  // 12. Galeri booking lain (belum terbit) tidak bisa dibuka klien
  const unpublished = await cp.request.get(`${BASE}/g/token-ngawur-123`);
  ok(unpublished.status() === 404, "token galeri asal → 404");

  // 13. Harga: ubah pajak 11% eksklusif, cek booking baru
  await page.goto(`${BASE}/admin/harga`);
  await page.check("input[name=taxEnabled]");
  await page.fill("input[name=taxRate]", "11");
  await page.selectOption("select[name=pricesIncludeTax]", "0");
  await page.click("text=Simpan harga Manado");
  await page.waitForSelector("text=Harga & pajak disimpan");
  await page.goto(`${BASE}/kota/manado`);
  ok(await seen(page.locator("text=Harga belum termasuk PPN 11%")), "catatan pajak tampil di pricelist");
  await book(page, { date: day(5), time: "15:00", pkgText: "Personal 30 menit" });
  ok(await seen(page.locator("text=Rp399.600")), "pajak eksklusif: 360.000 + 11% = Rp399.600");
  // kembalikan
  await page.goto(`${BASE}/admin/harga`);
  await page.uncheck("input[name=taxEnabled]");
  await page.click("text=Simpan harga Manado");
  await page.waitForSelector("text=Harga & pajak disimpan");

  // 14. Role: buat Editor khusus Manado, pastikan tidak bisa buka Harga
  await page.goto(`${BASE}/admin/tim`);
  await page.click("text=+ Tambah anggota tim");
  const form = page.locator("form", { has: page.locator("input[name=password]") });
  await form.locator("input[name=name]").fill("Editor Uji");
  await form.locator("input[name=email]").fill(`editor${Date.now()}@fazt.photo`);
  const editorEmail = await form.locator("input[name=email]").inputValue();
  await form.locator("input[name=password]").fill("editor-password-123");
  await form.locator("select[name=roleId]").selectOption({ label: "Editor (PIC approve album)" });
  await form.locator("text=Buat akun").click();
  await page.waitForSelector("text=dibuat");
  const ed = await browser.newContext();
  const ep = await ed.newPage();
  await ep.goto(`${BASE}/admin/login`);
  await ep.fill("#email", editorEmail);
  await ep.fill("#password", "editor-password-123");
  await ep.click("button[type=submit]");
  await ep.waitForURL(`${BASE}/admin`);
  ok(!(await ep.locator("nav >> text=Harga & Pajak").count()), "Editor tidak melihat menu Harga");
  const r = await ep.goto(`${BASE}/admin/harga`);
  ok(await seen(ep.locator("h1", { hasText: "Tidak punya akses" })), "Editor ditolak membuka Harga (halaman Tidak punya akses)");

  // Ganti password Editor dari halaman Akun saya
  await ep.goto(`${BASE}/admin/akun`);
  await ep.fill("#current", "editor-password-123");
  await ep.fill("#next", "editor-password-baru-456");
  await ep.fill("#confirm", "editor-password-baru-456");
  await ep.click("text=Ganti password");
  ok(await seen(ep.locator("text=Password diganti")), "ganti password dari Akun saya");
  await shot(page, "08-tim");
  ok(errors.length === 0, `tidak ada error JS di browser ${errors.length ? errors.join(" | ") : ""}`);
  await browser.close();
  console.log("\nSEMUA UJI LOLOS");
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
