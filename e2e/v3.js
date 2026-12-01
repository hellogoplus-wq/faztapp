// Uji fitur tahap 3: GPS kota & kota terdekat, portfolio per kota, tambah ke kalender, bukti bayar,
// reschedule (1x, konfirmasi tim), cancel (DP non-refundable), portal fotografer (booking, file mentah, profil).
//   BASE_URL=http://localhost:3000 node e2e/v3.js      (server uji, bukan produksi)
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const OUT = path.join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toUpperCase();
const OFF = 400 + Math.floor(Math.random() * 5000);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const sql = (q) => require("child_process").execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }));

async function book(page, { date, time, email, password }) {
  await page.goto(`${BASE}/kota/manado`);
  await page.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
  await page.waitForURL(/\/booking/);
  await page.fill("#date", date);
  await page.locator(`[data-slot="${time}"]`).click();
  await page.fill("#location", "Taman Kesatuan Bangsa");
  await page.fill("#name", "Klien V3");
  await page.fill("#phone", "081234567890");
  if (email) {
    await page.fill("#email", email);
    await page.fill("#password", password);
  }
  await page.getByRole("button", { name: "Kirim booking" }).click();
  await page.waitForURL(/\/b\/FZ-/, { timeout: 15000 }).catch(async (e) => {
    throw new Error(`booking gagal: ${await page.locator("[data-sonner-toast]").allInnerTexts()} (${e.message.slice(0, 40)})`);
  });
  return page.url().split("/b/")[1];
}

(async () => {
  const proofImg = path.join(OUT, "bukti.jpg");
  await sharp({ create: { width: 600, height: 900, channels: 3, background: "#eef" } }).jpeg().toFile(proofImg);
  const rawFile = path.join(OUT, "IMG_0001.CR3");
  fs.writeFileSync(rawFile, Buffer.alloc(3 * 1024 * 1024, 7));

  // Sisa kota uji dari run yang gagal (tanpa booking) dibersihkan supaya "kota terdekat" konsisten.
  sql(`delete from "City" c where c.slug like 'bitung-%' and not exists (select 1 from "Booking" b where b."cityId" = c.id)`);
  sql(`UPDATE "User" SET "takesSessions" = false`); // mode 1 sesi sekaligus (kapasitas diuji di e2e/slots.js)
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (opts = {}) => {
    const c = await browser.newContext({ viewport: { width: 1360, height: 900 }, ...opts });
    const p = await c.newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  const owner = await ctx();
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);

  // ── Kota + GPS ──
  const slug = `bitung-${RUN.toLowerCase()}`;
  await owner.goto(`${BASE}/admin/kota`);
  const add = owner.locator("details", { hasText: "Tambah kota" });
  if (!(await add.evaluate((el) => el.open))) await add.locator("summary").click();
  await add.locator("input[name=name]").fill(`Bitung ${RUN}`);
  await add.locator("input[name=slug]").fill(slug);
  await add.getByLabel("Tempel link Google Maps").fill("https://www.google.com/maps/place/Bitung/@1.4404,125.1217,13z");
  ok((await add.locator("input[name=latitude]").inputValue()) === "1.4404", "link Google Maps terbaca jadi koordinat");
  await add.locator("textarea[name=about]").fill("Kota pelabuhan, spot: Pantai Batu Putih.");
  await add.getByRole("button", { name: "Tambah kota" }).click();
  ok(await toast(owner, "Kota disimpan"), "kota baru dengan GPS disimpan");

  // ── Kota terdekat (GPS pengunjung di Bitung) ──
  const visitor = await ctx({ geolocation: { latitude: 1.45, longitude: 125.15 }, permissions: ["geolocation"] });
  await visitor.goto(`${BASE}/#kota`);
  await visitor.getByRole("button", { name: "Kota terdekat" }).click();
  ok(await toast(visitor, `Kota terdekat: Fazt Bitung ${RUN}`), "pengunjung menemukan kota terdekat via GPS");
  const first = await visitor.locator("[data-testid=city-list] a").first().innerText();
  ok(first.includes(`Bitung ${RUN}`) && first.includes("km"), "kota terdekat diurutkan paling atas dengan jarak");
  await visitor.goto(`${BASE}/kota/${slug}`);
  ok(await seen(visitor.locator("text=Pantai Batu Putih")), "halaman kota menampilkan deskripsi kota");

  // ── Portfolio ──
  await visitor.goto(`${BASE}/portfolio`);
  ok(!(await visitor.locator("text=Foto klien ditampilkan dengan izin mereka").count()), "teks lama di halaman portfolio dihapus");
  ok(await seen(visitor.locator("[data-testid=portfolio-cities]", { hasText: `Bitung ${RUN}` })), "filter portfolio per kota");

  // ── Booking klien + tambah ke kalender ──
  const client = await ctx();
  const email = `v3-${RUN.toLowerCase()}@uji.fazt.photo`;
  const code = await book(client, { date: day(1), time: "10:00", email, password: "rahasia88" });
  ok(await seen(client.locator("[data-testid=booking-actions]")), "halaman booking punya tombol reschedule/cancel/kalender");
  await client.getByRole("button", { name: /Tambah ke kalender/ }).click();
  ok(await seen(client.getByRole("menuitem", { name: "Google Calendar" })), "menu tambah ke kalender (Google / iPhone)");
  await client.keyboard.press("Escape");
  const ics = await (await client.request.get(`${BASE}/api/b/${code}/ics`)).text();
  ok(ics.includes("BEGIN:VEVENT") && ics.includes("TRIGGER:-PT60M"), "file .ics berisi pengingat 1 jam sebelum");

  // ── Bukti bayar ──
  await client.fill("#pf-bank", "BCA");
  await client.fill("#pf-holder", "Klien V3");
  await client.setInputFiles("input[aria-label='File bukti transfer']", proofImg);
  await client.getByRole("button", { name: /Kirim bukti bayar/ }).click();
  ok(await toast(client, "Bukti bayar terkirim"), "klien upload bukti bayar DP");
  await client.reload();
  ok(await seen(client.locator("[data-testid=proofs]", { hasText: "Sedang dicek" })), "status bukti: sedang dicek");
  ok(await seen(client.locator("text=Bukti bayar sedang dicek tim Fazt")), "kotak DP berubah jadi 'sedang dicek'");

  await owner.goto(`${BASE}/admin`);
  ok(await seen(owner.locator("[data-testid=to-review]", { hasText: "bukti bayar menunggu dicek" })), "dashboard: bukti bayar menunggu dicek");
  await owner.goto(`${BASE}/admin/bookings?cek=bukti`);
  ok(await seen(owner.locator("[data-testid=city-tabs]", { hasText: "Manado" })), "Booking & Galeri punya tab per kota");
  await owner.locator("tbody tr", { hasText: code }).locator("a").first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  const bookingUrl = owner.url();
  const proofs = owner.locator("[data-testid=admin-proofs]");
  ok(await seen(proofs.locator("img[alt='Bukti transfer']")), "admin melihat gambar bukti transfer");
  await proofs.getByRole("button", { name: "Tolak" }).click();
  ok(await toast(owner, "Tulis alasan penolakan"), "tolak bukti wajib pakai alasan");
  await proofs.getByRole("button", { name: "Konfirmasi paid" }).click();
  ok(await toast(owner, "Pembayaran DP"), "admin konfirmasi bukti → pembayaran DP tercatat");
  await owner.reload();
  ok(await seen(owner.locator("text=Terkonfirmasi")), "booking otomatis terkonfirmasi");
  ok(await seen(client.locator("[data-testid=proofs]", { hasText: "Diterima" }), 25000), "halaman klien ikut berubah 'Diterima' tanpa reload manual");
  ok(sql(`select count(*) from "EmailLog" where "to"='${email}' and kind='paymentReceived' and status='SENT'`) === "1", "email 'Pembayaran diterima' terkirim ke klien");

  // ── Reschedule ──
  const other = await ctx();
  await book(other, { date: day(5), time: "10:00", email: `v3b-${RUN.toLowerCase()}@uji.fazt.photo`, password: "rahasia88" });
  await client.getByRole("button", { name: "Reschedule" }).click();
  await client.fill("#rs-date", day(5));
  await client.locator('[role=dialog] [data-slot="10:30"]').waitFor();
  ok(await client.locator('[role=dialog] [data-slot="10:30"]').isDisabled(), "reschedule: jam yang sudah terisi tidak bisa dipilih");
  await client.fill("#rs-reason", "Ada acara keluarga");
  await client.fill("#rs-date", day(6));
  await client.locator('[role=dialog] [data-slot="15:00"]').click();
  await client.getByRole("button", { name: "Kirim permintaan" }).click();
  ok(await toast(client, "Permintaan reschedule terkirim"), "klien mengajukan reschedule dengan alasan");
  await client.reload();
  ok(await seen(client.locator("[data-testid=reschedule-pending]")), "status reschedule menunggu konfirmasi");
  ok(!(await client.getByRole("button", { name: "Reschedule" }).count()), "tombol reschedule hilang selama menunggu");

  await owner.goto(bookingUrl);
  const rs = owner.locator("[data-testid=admin-reschedules]");
  ok(await seen(rs.locator("text=Ada acara keluarga")), "admin melihat alasan reschedule");
  owner.once("dialog", (d) => d.accept());
  await rs.getByRole("button", { name: "Setujui jadwal baru" }).click();
  ok(await toast(owner, "Jadwal dipindah"), "admin menyetujui → jadwal dipindah");
  await client.reload();
  const [y, m, d] = day(6).split("-").map(Number);
  const dayNum = String(d);
  ok(await seen(client.locator("main", { hasText: `${dayNum} ` })), "jadwal baru tampil di halaman klien");
  ok(await seen(client.locator("text=Jatah reschedule sudah terpakai")), "jatah reschedule 1x terpakai");
  ok(!(await client.getByRole("button", { name: "Reschedule" }).count()), "tidak bisa reschedule kedua kali");

  // ── Portal fotografer: booking & galeri, file mentah, profil ──
  await owner.goto(bookingUrl);
  const ownerName = sql(`select name from "User" where email = '${ADMIN_EMAIL}'`);
  await owner.locator("select[name=photographerId]").selectOption({ label: ownerName });
  await owner.getByRole("button", { name: "Simpan penugasan" }).click();
  ok(await toast(owner, "Fotografer"), "owner ditugaskan sebagai fotografer");
  await owner.goto(`${BASE}/fotografer/booking?tab=semua&q=${code}`);
  ok(await seen(owner.locator("[data-testid=fg-booking]", { hasText: "Klien V3" })), "portal fotografer: halaman Booking & Galeri");
  await owner.locator("[data-testid=fg-booking]", { hasText: "Klien V3" }).first().click();
  await owner.waitForURL(/\/fotografer\/sesi\//);
  const sesiUrl = owner.url();
  // Panel file mentah muncul setelah sesi selesai: tandai selesai lewat admin (jalur manual).
  await owner.goto(bookingUrl);
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Sesi selesai tanpa QR (manual)" }).click();
  ok(await toast(owner, "Status diperbarui"), "sesi ditandai selesai");
  await owner.goto(sesiUrl);
  const raw = owner.locator("[data-testid=raw-files]");
  await raw.locator("input[name=rawLink]").fill("https://drive.google.com/drive/folders/uji-" + RUN);
  await raw.getByRole("button", { name: "Simpan link" }).click();
  ok(await toast(owner, "Link file mentah disimpan"), "fotografer menyimpan link Google Drive");
  await raw.locator("input[type=file]").setInputFiles(rawFile);
  await owner.waitForSelector("text=1/1 terupload.", { timeout: 60000 });
  await owner.reload();
  ok(await seen(raw.locator("text=IMG_0001.CR3")), "fotografer upload file RAW (3 MB)");
  const href = await raw.getByRole("link", { name: "Download IMG_0001.CR3" }).getAttribute("href");
  const dl = await owner.request.get(`${BASE}${href}`);
  ok(dl.ok() && (await dl.body()).length === 3 * 1024 * 1024, "file RAW bisa didownload utuh");
  await owner.goto(bookingUrl);
  ok(await seen(owner.locator("[data-testid=raw-files]", { hasText: "drive.google.com" })), "admin melihat link & file mentah");

  await owner.goto(`${BASE}/fotografer/profil`);
  await owner.fill("#p-gear", "Sony A7 IV, 85mm f/1.8");
  await owner.fill("#p-style", "Candid warm tone");
  await owner.fill("#p-bio", "Sabar dengan anak-anak");
  await owner.getByRole("button", { name: "Simpan profil" }).click();
  ok(await toast(owner, "Profil disimpan"), "fotografer mengisi alat, style & karakter");
  await owner.goto(`${BASE}/admin/tim`);
  ok(await seen(owner.locator("[data-testid=staff-profile]", { hasText: "Profil" })), "owner melihat profil fotografer di Tim");

  // ── Cancel (DP non-refundable) ──
  const code2 = await book(client, { date: day(8), time: "09:00" });
  await client.getByRole("button", { name: "Batalkan booking" }).click();
  ok(await seen(client.locator("text=DP tidak dapat dikembalikan (non-refundable)")), "dialog cancel menegaskan DP non-refundable");
  await client.fill("#cc-reason", "Berubah rencana");
  await client.getByLabel("Saya mengerti DP tidak dapat dikembalikan.").check();
  client.once("dialog", (d) => d.accept());
  await client.getByRole("button", { name: "Ya, batalkan booking" }).click();
  ok(await seen(client.locator("text=Booking dibatalkan")), "klien membatalkan booking");
  ok(!(await client.locator("[data-testid=booking-actions]").count()), "booking batal tidak bisa diubah lagi");
  await owner.goto(`${BASE}/admin/bookings?q=${code2}`);
  await owner.locator("tbody a").first().click();
  ok(await seen(owner.locator("text=Dibatalkan oleh klien")), "admin melihat pembatalan oleh klien + alasan");

  // ── Bersihkan kota uji ──
  await owner.goto(`${BASE}/admin/kota`);
  const det = owner.locator("details", { hasText: `Bitung ${RUN}` });
  await det.locator("summary").click();
  owner.once("dialog", (d) => d.accept());
  await det.getByRole("button", { name: `Hapus Bitung ${RUN}` }).click();
  ok(await toast(owner, "dihapus"), "kota uji dihapus");

  await owner.screenshot({ path: path.join(OUT, "v3-owner.png") });
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI V3 LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
