// Uji fitur: kupon, pembayaran, kalender/libur, blok fotografer, ulang tahun, avatar,
// pencarian & hapus kota, portfolio manual, hapus data. Jalankan terhadap server uji, bukan produksi.
//   BASE_URL=http://localhost:3000 node e2e/features.js
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const OUT = path.join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toUpperCase();
const OFF = 400 + Math.floor(Math.random() * 5000); // tanggal jauh & acak agar tidak bertabrakan dengan run sebelumnya
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }));

async function fillBooking(page, { date, time, pkgText = "1 jam", email, password, coupon }) {
  await page.goto(`${BASE}/kota/manado`);
  await page.locator("[data-testid=package]", { hasText: pkgText }).first().getByRole("link", { name: "Booking" }).click();
  await page.waitForURL(/\/booking/);
  await page.fill("#date", date);
  await page.fill("#time", time);
  await page.fill("#location", "Pantai Malalayang");
  await page.fill("#name", "Klien Fitur");
  await page.fill("#phone", "081234567890");
  if (email) {
    await page.fill("#email", email);
    await page.fill("#password", password);
  }
  if (coupon) {
    await page.getByLabel("Kode kupon").fill(coupon);
    await page.getByRole("button", { name: "Pakai" }).click();
  }
}
async function submitBooking(page) {
  // Selesai saat pindah ke halaman booking ATAU saat popup notifikasi muncul (booking ditolak).
  await page.getByRole("button", { name: "Kirim booking" }).click();
  await Promise.race([
    page.waitForURL(/\/b\/FZ-/, { timeout: 12000 }),
    page.locator("[data-sonner-toast]").first().waitFor({ timeout: 12000 }),
  ]).catch(() => {});
}
async function staffLogin(page, email, password) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp) => {
    const p = await (await browser.newContext({ viewport: vp ?? { width: 1360, height: 900 } })).newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    return p;
  };
  const owner = await ctx();
  await staffLogin(owner, ADMIN_EMAIL, ADMIN_PASSWORD);
  await owner.waitForURL(`${BASE}/admin`);

  // ── Kupon ──
  const code = `HEMAT${RUN}`;
  await owner.goto(`${BASE}/admin/kupon`);
  const form = owner.locator("details", { hasText: "Buat kupon" });
  if (!(await form.evaluate((el) => el.open))) await form.locator("summary").click();
  await form.locator("input[name=code]").fill(code);
  await form.locator("input[name=name]").fill(`Uji ${RUN}`);
  await form.locator("input[name=value]").fill("10");
  await form.getByRole("button", { name: "Buat kupon" }).click();
  ok(await toast(owner, `Kupon ${code} disimpan`), "owner membuat kupon 10% (notifikasi popup)");

  const client = await ctx({ width: 1280, height: 900 });
  const email = `fitur-${RUN.toLowerCase()}@uji.fazt.photo`;
  await fillBooking(client, { date: day(1), time: "09:00", email, password: "rahasia8", coupon: code });
  ok(await seen(client.locator("[data-testid=coupon-applied]", { hasText: "Rp83.000" })), "kupon dipakai di form: potongan Rp83.000 dari Rp830.000");
  ok(await seen(client.locator("[data-testid=estimate]", { hasText: "Rp747.000" })), "estimasi turun ke Rp747.000");
  await submitBooking(client);
  ok(await seen(client.locator("[data-testid=invoice]", { hasText: `Diskon (${code})` })), "invoice menampilkan diskon kupon");
  ok(await seen(client.locator("[data-testid=invoice]", { hasText: "Rp747.000" })), "total booking Rp747.000");
  const bookingCode = client.url().split("/b/")[1];

  await fillBooking(client, { date: day(2), time: "09:00", coupon: code });
  ok(await toast(client, "Kupon sudah kamu pakai"), "kupon yang sama ditolak untuk kedua kali (popup)");

  // ── Pembayaran: lebih bayar ditolak, hapus hanya Owner ──
  await owner.goto(`${BASE}/admin/bookings?q=${bookingCode}`);
  await owner.locator("tbody a", { hasText: "Klien Fitur" }).first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  const bookingUrl = owner.url();
  await owner.getByRole("button", { name: "Catat pembayaran" }).click(); // DP 374.000
  ok(await toast(owner, "Pembayaran tercatat"), "DP tercatat");
  await owner.locator("select[name=kind]").selectOption("LAINNYA");
  await owner.fill("input[name=amount]", "500000");
  await owner.getByRole("button", { name: "Catat pembayaran" }).click();
  ok(await toast(owner, "Melebihi sisa tagihan"), "pembayaran yang melebihi total ditolak");
  await owner.locator("select[name=kind]").selectOption("PELUNASAN");
  await owner.fill("input[name=amount]", "373000");
  await owner.getByRole("button", { name: "Catat pembayaran" }).click();
  await owner.waitForTimeout(800);
  await owner.reload();
  ok(await seen(owner.locator("[data-testid=due]", { hasText: "Rp0" })), "lunas: sisa Rp0");
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: /Hapus pembayaran PELUNASAN/ }).click();
  await owner.waitForTimeout(800);
  await owner.reload();
  ok(await seen(owner.locator("[data-testid=due]", { hasText: "Rp373.000" })), "owner menghapus pembayaran salah → sisa dihitung ulang");

  // ── Hari libur kota ──
  await owner.goto(`${BASE}/admin/kalender?kota=manado`);
  await owner.fill("#blk-date", day(3));
  await owner.fill("#blk-reason", `Libur uji ${RUN}`);
  await owner.getByRole("button", { name: "Simpan libur" }).click();
  ok(await toast(owner, "Libur disimpan"), "owner menyimpan hari libur di kalender");
  await owner.goto(`${BASE}/admin/kalender?kota=manado&bulan=${day(3).slice(0, 7)}`);
  ok(await seen(owner.locator("[data-testid=agenda]", { hasText: `Libur uji ${RUN}` })), "hari libur tampil di kalender owner");
  await fillBooking(client, { date: day(3), time: "10:00" });
  await submitBooking(client);
  ok(await toast(client, "sedang libur"), "booking di hari libur ditolak (popup)");
  ok((await client.inputValue("#location")) === "Pantai Malalayang", "isian form tetap ada setelah popup error");

  // ── Fotografer: blok jam tidak tersedia ──
  const fotoEmail = `foto-${RUN.toLowerCase()}@uji.fazt.photo`;
  await owner.goto(`${BASE}/admin/tim`);
  const nu = owner.locator("section", { hasText: "Tambah anggota tim" });
  await nu.locator("input[name=name]").fill(`Foto ${RUN}`);
  await nu.locator("input[name=email]").fill(fotoEmail);
  await nu.locator("input[name=password]").fill("foto1234");
  await nu.locator("select[name=roleId]").selectOption({ label: "Fotografer" });
  await nu.getByRole("button", { name: "Buat akun" }).click();
  ok(await toast(owner, "dibuat"), "owner membuat fotografer");
  const ph = await ctx({ width: 390, height: 844 });
  await staffLogin(ph, fotoEmail, "foto1234");
  await ph.waitForURL(`${BASE}/fotografer`);
  await ph.goto(`${BASE}/fotografer/kalender`);
  await ph.fill("#blk-date", day(4));
  await ph.fill("#blk-reason", `Acara keluarga ${RUN}`);
  await ph.getByRole("button", { name: "Simpan" }).click();
  ok(await toast(ph, "tidak akan ditugaskan"), "fotografer memblok hari tidak tersedia");
  ok(await seen(ph.locator("[data-testid=block-list]", { hasText: `Acara keluarga ${RUN}` })), "blok tampil di kalender fotografer");
  await fillBooking(client, { date: day(4), time: "09:00" });
  await submitBooking(client);
  const blockedCode = client.url().split("/b/")[1];
  await owner.goto(`${BASE}/admin/bookings?q=${blockedCode}`);
  await owner.locator("tbody a").first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  const blockedUrl = owner.url();
  await owner.locator("select[name=photographerId]").selectOption({ label: `Foto ${RUN}` });
  await owner.getByRole("button", { name: "Simpan penugasan" }).click();
  ok(await toast(owner, "tidak tersedia"), "owner tidak bisa menugaskan fotografer di jam yang diblok");

  // ── Ulang tahun & avatar ──
  const bday = new Date(Date.now() - 25 * 365.25 * 86400000).toISOString().slice(0, 10).slice(0, 5) + new Date().toISOString().slice(5, 10);
  await client.goto(`${BASE}/akun`);
  await client.fill("#p-birth", bday);
  await client.getByRole("button", { name: "Simpan profil" }).click();
  ok(await toast(client, "Profil disimpan"), "klien menyimpan tanggal lahir");
  await client.reload();
  ok(await seen(client.locator("[data-testid=my-coupons]", { hasText: "Ulang tahun" })), "kupon ulang tahun 10% otomatis muncul di akun");
  ok(await client.locator("#p-birth").isDisabled(), "tanggal lahir terkunci setelah diisi");
  const avatarFile = path.join(OUT, "photos", "IMG_10.jpg");
  if (fs.existsSync(avatarFile)) {
    await client.setInputFiles("input[aria-label='File foto profil']", avatarFile);
    ok(await seen(client.locator("[data-testid=avatar]")), "klien upload foto profil");
    await client.goto(BASE);
    ok(await seen(client.locator("header img[src='/api/akun/avatar']")), "avatar tampil di header");
  }
  await fillBooking(client, { date: day(5), time: "09:00" });
  await client.locator("button", { hasText: "Ulang tahun" }).click();
  ok(await seen(client.locator("[data-testid=coupon-applied]", { hasText: "Rp83.000" })), "kupon ulang tahun bisa dipilih langsung di form booking");

  // ── Kota: pencarian di landing & hapus ──
  await owner.goto(`${BASE}/admin/kota`);
  for (const n of ["Alfa", "Beta", "Gama"]) {
    const add = owner.locator("details", { hasText: "Tambah kota" });
    if (!(await add.evaluate((el) => el.open))) await add.locator("summary").click();
    await add.locator("input[name=name]").fill(`${n} ${RUN}`);
    await add.locator("input[name=slug]").fill(`${n.toLowerCase()}-${RUN.toLowerCase()}`);
    await add.getByRole("button", { name: "Tambah kota" }).click();
    const made = await toast(owner, "Kota disimpan");
    if (!made) console.log("DEBUG kota", n, await owner.locator("[data-sonner-toast]").allTextContents(), await add.evaluate((el) => el.open));
    ok(made, `owner menambah kota ${n}`);
    await owner.reload();
  }
  await client.goto(`${BASE}/#kota`);
  ok(await seen(client.getByLabel("Cari kota")), "landing menampilkan pencarian kota bila kotanya banyak");
  await client.getByLabel("Cari kota").fill(`Beta ${RUN}`);
  ok((await client.locator("[data-testid=city-list] a").count()) === 1, "pencarian kota memfilter daftar");
  for (const n of ["Alfa", "Beta", "Gama"]) {
    await owner.goto(`${BASE}/admin/kota`);
    const d = owner.locator("details", { hasText: `${n} ${RUN}` });
    await d.locator("summary").click();
    owner.once("dialog", (x) => x.accept());
    await d.getByRole("button", { name: `Hapus ${n} ${RUN}` }).click();
    ok(await toast(owner, `Kota ${n} ${RUN} dihapus`), `kota ${n} dihapus`);
  }
  await owner.goto(`${BASE}/admin/kota`);
  const mdo = owner.locator("details", { hasText: "/kota/manado" });
  await mdo.locator("summary").click();
  owner.once("dialog", (x) => x.accept());
  await mdo.getByRole("button", { name: "Hapus Manado" }).click();
  ok(await toast(owner, "tidak bisa dihapus"), "kota yang punya booking tidak bisa dihapus");

  // ── Portfolio manual ──
  if (fs.existsSync(avatarFile)) {
    await owner.goto(`${BASE}/admin/portfolio`);
    await owner.setInputFiles("input[type=file]", avatarFile);
    await owner.waitForSelector("text=1/1 terupload.", { timeout: 30000 });
    await owner.reload();
    ok(await seen(owner.locator("[data-testid=manual-portfolio] img")), "owner upload foto portfolio manual");
    await client.goto(`${BASE}/portfolio`);
    ok(await seen(client.locator("[data-testid=portfolio-grid] img[src*='/api/portfolio/m/']")), "foto manual tampil di halaman /portfolio");
  }

  // ── Hapus data (Owner) ──
  await ph.goto(blockedUrl);
  ok((await ph.getByRole("button", { name: "Hapus booking" }).count()) === 0, "fotografer tidak melihat tombol hapus booking");
  await ph.goto(bookingUrl);
  ok((await ph.getByRole("button", { name: /Hapus pembayaran/ }).count()) === 0, "fotografer tidak bisa menghapus pembayaran");
  await owner.goto(blockedUrl);
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Hapus booking" }).click();
  await owner.waitForURL(`${BASE}/admin/bookings`);
  ok((await owner.request.get(`${BASE}/b/${blockedCode}`)).status() === 404, "owner menghapus booking");
  await owner.goto(`${BASE}/admin/tim`);
  owner.once("dialog", (d) => d.accept());
  await owner.locator("tr", { hasText: fotoEmail }).getByRole("button", { name: "Hapus" }).click();
  ok(await toast(owner, `Foto ${RUN} dihapus`), "owner menghapus user");

  await owner.screenshot({ path: path.join(OUT, "fitur-tim.png"), fullPage: true });
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI FITUR LOLOS");
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
