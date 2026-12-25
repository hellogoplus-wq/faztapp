// Uji alur lengkap Fazt WebApp di browser (Playwright).
// Jalankan terhadap server dev/staging, JANGAN produksi (membuat booking, akun & user uji):
//   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... TEST_DATABASE_URL=... node e2e/flow.js
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
// Menggeser waktu di database untuk mensimulasikan jalannya sesi (khusus lingkungan uji).
const sql = (q) => execSync(`psql "${DB}" -qtAc ${JSON.stringify(q)}`).toString().trim();

const DIR = path.dirname(__filename);
const OUT = path.join(DIR, "output");
fs.mkdirSync(path.join(OUT, "photos"), { recursive: true });
const RUN = Date.now().toString(36);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const OFF = 10 + Math.floor(Math.random() * 300);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);

async function makePhotos() {
  const sharp = require("sharp");
  const cols = [[200, 120, 80], [60, 90, 160], [230, 200, 150], [90, 140, 90], [180, 80, 110]];
  return Promise.all(
    cols.map(async (c, i) => {
      const f = path.join(OUT, "photos", `IMG_${10 + i}.jpg`);
      await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: c[0], g: c[1], b: c[2] } } }).jpeg().toFile(f);
      return f;
    }),
  );
}

/** Video palsu untuk kamera: gambar QR di latar putih, format y4m (dibaca Chromium sebagai webcam). */
async function qrVideo(url) {
  const QRCode = require("qrcode");
  const png = path.join(OUT, "qr.png");
  const y4m = path.join(OUT, "qr.y4m");
  await QRCode.toFile(png, url, { width: 360, margin: 4 });
  execSync(`ffmpeg -y -loglevel error -loop 1 -i "${png}" -vf "pad=640:480:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p" -t 2 -r 10 "${y4m}"`);
  return y4m;
}

async function book(page, { date, time, pkgText, email, password }) {
  await page.goto(`${BASE}/kota/manado`);
  await page.locator("[data-testid=package]", { hasText: pkgText }).first().getByRole("link", { name: "Booking" }).click();
  await page.waitForURL(/\/booking/);
  await page.fill("#date", date);
  await page.locator(`[data-slot="${time}"]`).click(); // pilih jam dari daftar jam tersedia
  await page.fill("#location", "Pantai Malalayang");
  await page.fill("#people", "4");
  await page.fill("#name", "Keluarga Uji");
  await page.fill("#phone", "081234567890");
  if (email) {
    await page.fill("#email", email);
    await page.fill("#password", password);
  }
  await Promise.all([page.waitForURL(/\/b\/FZ-/, { timeout: 8000 }).catch(() => {}), page.click("button[type=submit]")]);
  await page.waitForLoadState("networkidle");
}

async function staffLogin(page, email, password) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
}

(async () => {
  // Uji ini memakai mode "1 sesi sekaligus" (kapasitas fotografer diuji di e2e/slots.js).
  sql(`UPDATE "User" SET "takesSessions" = false`);
  const PHOTOS = await makePhotos();
  const browser = await chromium.launch();
  const errors = [];
  const track = (p, tag) => p.on("pageerror", (e) => errors.push(`${tag} ${p.url()}: ${e.message}`));

  // ── 1. Situs publik ──
  const client = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const cp = await client.newPage();
  track(cp, "klien");
  await cp.goto(BASE);
  ok(await seen(cp.locator("h1", { hasText: "Fazt jadinya" })), "landing page tampil");
  await cp.goto(`${BASE}/kota/manado`);
  ok((await cp.locator("[data-testid=package]").count()) === 11, "11 paket Manado tampil");
  ok(await seen(cp.locator("text=Rp480.000")), "harga Rp480.000 tampil");

  // ── 2. Booking + akun klien baru ──
  const clientEmail = `klien-${RUN}@uji.fazt.photo`;
  await book(cp, { date: day(3), time: "09:00", pkgText: "1 jam", email: clientEmail, password: "rahasia8" });
  ok(cp.url().includes("/b/FZ-"), "booking + akun klien dibuat (password 8 karakter)");
  const code = cp.url().split("/b/")[1];
  ok(await seen(cp.locator("text=Menunggu DP")), "status Menunggu DP");
  ok(await seen(cp.locator("header a[href='/akun']")), "klien otomatis login setelah booking");

  // bentrok jadwal, lalu jam yang aman (sudah login: tanpa isi email/password)
  await cp.goto(`${BASE}/kota/manado`);
  await cp.locator("[data-testid=package]", { hasText: "30 menit" }).first().getByRole("link", { name: "Booking" }).click();
  await cp.fill("#date", day(3));
  await cp.locator('[data-slot="10:00"]').waitFor();
  ok(await cp.locator('[data-slot="10:00"]').isDisabled(), "jam yang bentrok (termasuk jeda antar sesi) tidak bisa dipilih");
  ok(!(await cp.locator('[data-slot="11:00"]').isDisabled()), "jam setelah jeda tetap bisa dipilih");
  await book(cp, { date: day(3), time: "11:00", pkgText: "30 menit" });
  ok(cp.url().includes("/b/FZ-"), "booking jam 11:00 (setelah jeda) diterima, masuk akun yang sama");
  const code2 = cp.url().split("/b/")[1];

  // email sama dari browser lain → diminta masuk
  const other = await (await browser.newContext()).newPage();
  await book(other, { date: day(4), time: "09:00", pkgText: "1 jam", email: clientEmail, password: "lainlain1" });
  ok(await seen(other.locator("text=Email sudah terdaftar")), "email yang sudah terdaftar ditolak, diarahkan masuk");
  await other.goto(`${BASE}/masuk`);
  await other.fill("#email", clientEmail);
  await other.fill("#password", "salah123");
  await other.click("button[type=submit]");
  ok(await seen(other.locator("text=Email atau password salah")), "login klien dengan password salah ditolak");
  ok((await other.inputValue("#email")) === clientEmail, "email tidak terhapus setelah password salah");
  await other.fill("#password", "rahasia8");
  await other.click("button[type=submit]");
  await other.waitForURL(`${BASE}/akun`);
  ok((await other.locator("[data-testid=upcoming-session]").count()) === 2, "login klien: 2 sesi tampil di akun");

  // ── 3. Owner: buat fotografer, DP, tugaskan ──
  const owner = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  track(owner, "owner");
  await owner.goto(`${BASE}/admin`);
  ok(owner.url().includes("/admin/login"), "panel tim terlindungi");
  await staffLogin(owner, ADMIN_EMAIL, "salah-password");
  ok(await seen(owner.locator("text=Email atau password salah")), "password tim salah ditolak");
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);
  ok(await seen(owner.locator("[data-testid=kpis]")), "dashboard owner tampil");
  await shot(owner, "01-dashboard");

  const fotoEmail = `fotografer-${RUN}@uji.fazt.photo`;
  await owner.goto(`${BASE}/admin/tim`);
  const newUser = owner.locator("section", { hasText: "Tambah anggota tim" });
  await newUser.locator("input[name=name]").fill(`Fotografer ${RUN}`);
  await newUser.locator("input[name=email]").fill(fotoEmail);
  await newUser.locator("input[name=password]").fill("foto1234");
  await newUser.locator("select[name=roleId]").selectOption({ label: "Fotografer" });
  await newUser.locator("button[type=submit]").click();
  ok(await seen(owner.locator(`text=User ${fotoEmail} dibuat`)), "owner membuat akun fotografer (password 8 karakter)");

  await owner.goto(`${BASE}/admin/bookings?q=${code}`);
  await owner.locator("tbody a", { hasText: "Keluarga Uji" }).first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  const bookingUrl = owner.url();
  await owner.getByRole("button", { name: "Catat pembayaran" }).click();
  await owner.locator("[data-sonner-toast]", { hasText: "Pembayaran tercatat" }).waitFor();
  await owner.reload();
  ok(await seen(owner.locator("[data-testid=status]", { hasText: "Terkonfirmasi" })), "DP tercatat → Terkonfirmasi");
  await owner.locator("select[name=photographerId]").selectOption({ label: `Fotografer ${RUN}` });
  await owner.getByRole("button", { name: "Simpan penugasan" }).click();
  ok(await seen(owner.locator("text=Fotografer ditugaskan")), "owner menugaskan fotografer");

  // ── 4. Portal fotografer ──
  const ph = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  track(ph, "fotografer");
  await staffLogin(ph, fotoEmail, "foto1234");
  await ph.waitForURL(`${BASE}/fotografer`);
  ok(true, "fotografer login → langsung ke portal fotografer");
  const confirm = ph.locator("[data-testid=to-confirm]", { hasText: "Keluarga Uji" });
  ok(await seen(confirm), "sesi yang ditugaskan muncul di 'Perlu konfirmasi'");
  await confirm.getByRole("button", { name: "Terima sesi" }).first().click();
  ok(await seen(ph.locator("[data-sonner-toast]", { hasText: "Setujui dulu Syarat" })), "belum setuju S&K mitra → tidak bisa terima sesi");
  await ph.locator("[data-testid=terms-banner]").click();
  await ph.waitForURL(/\/fotografer\/syarat/);
  const accept = ph.locator("[data-testid=terms-accept]").first();
  await accept.locator("input[name=agree]").check();
  await accept.getByRole("button", { name: "Saya setuju" }).click();
  ok(await seen(ph.locator("[data-sonner-toast]", { hasText: "sudah bisa menerima sesi" })), "fotografer menyetujui S&K mitra");
  await ph.goto(`${BASE}/fotografer`);
  ok(!(await seen(ph.locator("[data-testid=terms-banner]"), 2000)), "banner S&K hilang setelah disetujui");
  await confirm.getByRole("button", { name: "Terima sesi" }).first().click();
  ok(await seen(ph.locator("[data-sonner-toast]", { hasText: "Sesi diterima" })), "fotografer menerima sesi");
  await ph.reload();
  ok(await seen(ph.locator("[data-testid=my-session]", { hasText: "Keluarga Uji" })), "sesi yang diterima tampil di jadwal fotografer");
  await shot(ph, "02-fotografer");

  // ── 5. Check-in lewat SCANNER di aplikasi (kamera palsu menayangkan QR klien) ──
  sql(`UPDATE "Booking" SET "startAt" = "startAt" - interval '400 days', "endAt" = "endAt" - interval '400 days' WHERE code NOT IN ('${code}', '${code2}') AND "startAt" < now() + interval '12 hours' AND "endAt" > now() - interval '12 hours'`);
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '30 minutes', "endAt" = now() + interval '90 minutes' WHERE code = '${code}'`);
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '10 hours', "endAt" = now() + interval '630 minutes' WHERE code = '${code2}'`);
  await cp.goto(`${BASE}/b/${code}`);
  ok(await seen(cp.locator(".qr svg")), "klien melihat QR check-in setelah DP");
  ok(await seen(cp.locator("text=/Berganti dalam \\d+ detik/")), "QR menampilkan hitung mundur 60 detik");
  await shot(cp, "03-qr-klien");
  const checkinUrl = await cp.locator(".qr").getAttribute("data-checkin-url");

  const camBrowser = await chromium.launch({
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${await qrVideo(checkinUrl)}`],
  });
  const cam = await (await camBrowser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["camera"] })).newPage();
  track(cam, "scanner");
  await staffLogin(cam, fotoEmail, "foto1234");
  await cam.waitForURL(`${BASE}/fotografer`);
  await cam.goto(`${BASE}/fotografer/scan`);
  await cam.waitForURL(/\/checkin\//, { timeout: 15000 });
  ok(true, "scanner di aplikasi membaca QR dari kamera → halaman check-in");
  await cam.getByRole("button", { name: /Mulai sesi sekarang/ }).click();
  await cam.waitForURL(/\/fotografer\/sesi\//);
  ok(await seen(cam.locator("[data-phase=running] .timer")), "fotografer check-in → timer sesi berjalan");
  const sesiUrl = cam.url();
  await shot(cam, "04-sesi-fotografer");
  await cam.goto(`${BASE}/checkin/palsu.palsu`);
  ok(await seen(cam.locator("text=QR tidak valid")), "QR palsu ditolak");
  await cam.goto(checkinUrl.replace(/^https?:\/\/[^/]+/, BASE));
  await cam.waitForURL(/\/fotografer\/sesi\//);
  ok(true, "scan ulang QR yang sama aman (langsung ke layar sesi)");
  ok(await seen(cp.locator("[data-phase=running]")), "HP klien otomatis berubah ke timer sesi");

  // Klien terlambat 15 menit: waktu tetap dihitung dari jadwal booking.
  sql(`UPDATE "Booking" SET "startAt" = "checkedInAt" - interval '15 minutes', "endAt" = "checkedInAt" + interval '45 minutes' WHERE code = '${code}'`);
  await cam.reload();
  ok(await seen(cam.locator("[data-testid=late-note]", { hasText: "Klien terlambat 15 menit" })), "fotografer: keterlambatan klien dihitung otomatis");
  const left = await cam.locator(".timer").innerText();
  ok(/^(4[0-5]|3\d):/.test(left), `timer dihitung dari jadwal (sisa ${left}, bukan 60 menit)`);
  ok(await seen(cp.locator("[data-testid=client-late-note]", { hasText: "terlambat 15 menit" })), "klien melihat info keterlambatan sesuai S&K");
  cam.once("dialog", (d) => d.accept());
  await cam.getByTestId("photographer-late").click();
  ok(await seen(cam.locator("[data-testid=late-note]", { hasText: "karena fotografer" })), "fotografer menandai telat karena dirinya → dihitung dari check-in");
  let full = "";
  for (let i = 0; i < 20 && !/^(5\d|60):/.test(full); i++) { await cam.waitForTimeout(500); full = await cam.locator(".timer").innerText(); }
  ok(/^(5\d|60):/.test(full), `timer kembali durasi penuh (${full})`);

  // ── 6. Waktu habis → tambah waktu / selesai ──
  await owner.goto(`${BASE}/admin/harga?kota=manado`);
  await owner.locator("[data-testid='addon-Extra 30 menit'] input").fill("200000");
  await owner.getByRole("button", { name: "Simpan harga Manado" }).click();
  await owner.waitForSelector("text=Harga & pajak disimpan");

  sql(`UPDATE "Booking" SET "checkedInAt" = now() - interval '61 minutes' WHERE code = '${code}'`);
  ok(await seen(cp.locator("[data-phase=ended]", { hasText: "Waktu sesi habis" })), "klien dapat notifikasi sesi berakhir");
  ok(await seen(cp.locator("text=Tambah 30 menit (Rp200.000)")), "opsi tambah 30 menit tampil dengan harga");
  await cam.goto(sesiUrl);
  ok(await seen(cam.locator("[data-phase=ended]", { hasText: "Menunggu klien memilih" })), "fotografer melihat sesi berakhir");

  sql(`UPDATE "Booking" SET "startAt" = now() + interval '60 minutes', "endAt" = now() + interval '90 minutes' WHERE code = '${code2}'`);
  await cp.click("text=Tambah 30 menit");
  ok(await seen(cp.locator("text=bentrok dengan jadwal sesi berikutnya")), "tambah waktu yang bentrok ditolak");
  sql(`UPDATE "Booking" SET "startAt" = now() + interval '10 hours', "endAt" = now() + interval '630 minutes' WHERE code = '${code2}'`);
  await cp.click("text=Tambah 30 menit");
  ok(await seen(cp.locator("[data-phase=running]", { hasText: "termasuk tambahan 30 menit" })), "tambah 30 menit berhasil, timer jalan lagi");
  ok(await seen(cp.locator("[data-testid=invoice]", { hasText: "Rp1.030.000" })), "total naik: 830.000 + 200.000 = Rp1.030.000");

  sql(`UPDATE "Booking" SET "checkedInAt" = now() - interval '91 minutes' WHERE code = '${code}'`);
  await cp.getByRole("button", { name: /Selesai, terima kasih/ }).waitFor({ timeout: 10000 });
  await cp.getByRole("button", { name: /Selesai, terima kasih/ }).click();
  ok(await seen(cp.locator("[data-phase=done]", { hasText: "Galeri siap paling lambat" })), "klien selesai → info galeri ≤ 24 jam");
  await cam.goto(sesiUrl);
  ok(await seen(cam.locator("text=dikonfirmasi klien")), "fotografer melihat sesi diakhiri klien");

  // ── 7. Upload oleh fotografer, terbit oleh owner ──
  await cam.setInputFiles("input[type=file][accept^=image]", PHOTOS);
  await cam.waitForSelector("text=5/5 terupload.", { timeout: 60000 });
  await cam.reload();
  const order = await cam.locator("section img").evaluateAll((els) => els.map((e) => e.alt));
  ok(order.join(",") === "IMG_10.jpg,IMG_11.jpg,IMG_12.jpg,IMG_13.jpg,IMG_14.jpg", "fotografer upload 5 foto, urutan sesuai nama file");
  ok(await seen(cam.locator("[data-testid=sla]", { hasText: "sisa" })), "SLA 24 jam berjalan sejak sesi selesai");

  await owner.goto(bookingUrl);
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Approve & terbitkan galeri" }).click();
  await owner.getByRole("button", { name: "Tandai selesai" }).waitFor();
  await owner.reload();
  ok(await seen(owner.locator("[data-testid=status]", { hasText: "Galeri terbit" })), "owner approve → galeri terbit");
  ok(await seen(owner.locator("[data-testid=sla]", { hasText: "jam ✓" })), "SLA tercatat tepat waktu");
  const photoId = async (name) => (await owner.locator(`[data-testid=admin-photos] img[alt='${name}']`).getAttribute("src")).split("/p/")[1].split("/")[0];
  const id10 = await photoId("IMG_10.jpg");
  const id13 = await photoId("IMG_13.jpg");
  await shot(owner, "05-detail-booking");

  // ── 8. Akun klien: folder galeri, izin portfolio, galeri ──
  await cp.goto(`${BASE}/akun?tab=galeri`);
  ok(await seen(cp.locator("[data-testid=gallery-folder]")) && (await cp.locator("[data-testid=gallery-folder]").count()) === 1, "akun klien menampilkan galeri sebagai folder");
  await cp.goto(BASE);
  ok((await cp.locator(`img[src*="/api/portfolio/${id10}/"]`).count()) === 0, "foto belum tampil di portfolio sebelum klien mengizinkan");
  await cp.goto(`${BASE}/akun?tab=galeri`);
  await cp.getByRole("switch", { name: "Izinkan sebagai portfolio Fazt" }).click();
  await cp.waitForTimeout(800);
  await cp.goto(BASE);
  ok(await seen(cp.locator(`#portfolio img[src*="/api/portfolio/${id10}/"]`)), "klien mengizinkan tanpa ★ → 3 foto pertama otomatis tampil di portfolio");
  ok((await cp.locator(`img[src*="/api/portfolio/${id13}/"]`).count()) === 0, "foto ke-4 tidak ikut otomatis");
  await owner.getByRole("button", { name: /Jadikan portfolio IMG_13/ }).click();
  ok(await seen(owner.getByRole("button", { name: /Hapus dari portfolio IMG_13/ })), "owner memilih foto ★ untuk portfolio");
  await cp.goto(BASE);
  ok(await seen(cp.locator(`#portfolio img[src*="/api/portfolio/${id13}/"]`)), "foto ber-★ tampil di portfolio");
  ok((await cp.locator(`img[src*="/api/portfolio/${id10}/"]`).count()) === 0, "setelah ada ★, hanya foto ber-★ yang tampil");
  ok((await cp.request.get(`${BASE}/api/portfolio/${id10}/web`)).status() === 404, "foto yang tidak dipilih tidak bisa diakses publik");

  await cp.goto(`${BASE}/akun?tab=galeri`);
  await cp.locator(".gf-hit").first().click();
  await cp.waitForTimeout(1200); // tunggu animasi folder terbuka
  await cp.locator(".gf-sheet").last().click();
  await cp.waitForURL(/\/g\/.+\?foto=/);
  ok(await seen(cp.locator("[data-testid=pay-popup]", { hasText: "Lunasi untuk download" })), "galeri belum lunas → popup bayar muncul");
  ok((await cp.locator("[data-testid=pay-popup-cta]").getAttribute("href")).includes("bayar=1"), "popup → link bayar sisa tagihan");
  await cp.getByRole("button", { name: "Lihat pratinjau dulu" }).click();
  ok(await seen(cp.locator("[role=dialog]")), "klik foto di folder → galeri terbuka langsung di foto itu");
  ok(await seen(cp.locator("[role=dialog] button", { hasText: "Lunasi untuk download" })) && (await cp.locator("[role=dialog] a", { hasText: "Download" }).count()) === 0, "belum lunas → tombol download diganti 'Lunasi untuk download'");
  await cp.locator("[role=dialog] button", { hasText: "Love" }).click();
  await cp.locator("[role=dialog] button", { hasText: "Pilih" }).click();
  await cp.fill("input[name=c]", "Tolong cerahkan sedikit ya");
  await cp.getByRole("button", { name: "Kirim" }).click();
  await cp.waitForSelector("text=Tolong cerahkan sedikit ya");
  await shot(cp, "06-lightbox");
  await cp.getByRole("button", { name: "Tutup" }).click();
  ok(await seen(cp.locator("button", { hasText: "Favorit (1)" })), "love tersimpan");
  ok(await seen(cp.locator("button", { hasText: "Dipilih (1" })), "pilih tersimpan");
  await cp.reload();
  ok(await seen(cp.locator("button", { hasText: "Favorit (1)" })), "love bertahan setelah reload");
  ok((await cp.locator("[data-testid=photo-tile]").count()) === 5, "galeri berisi 5 foto");

  const galleryPath = new URL(cp.url()).pathname;
  const apiG = `${BASE}${galleryPath.replace("/g/", "/api/g/")}`;
  ok((await cp.request.get(`${apiG}/zip`)).status() === 402, "belum lunas → ZIP ditolak (402)");
  ok((await cp.request.get(`${apiG}/p/${id10}/full?dl=1`)).status() === 402, "belum lunas → download foto penuh ditolak");
  const pvRes = await cp.request.get(`${apiG}/p/${id10}/web?pv=1`);
  ok(pvRes.status() === 200 && pvRes.headers()["x-fazt-preview"] === "1", "belum lunas → foto tampil sebagai pratinjau ber-watermark");
  fs.writeFileSync(path.join(OUT, "07-watermark.jpg"), await pvRes.body());
  ok(await seen(owner.locator("[data-testid=gallery-locked-note]")) || (await owner.reload(), await seen(owner.locator("[data-testid=gallery-locked-note]"))), "admin: catatan galeri terkunci sampai lunas");
  sql(`UPDATE "Booking" SET "paidAmount" = total WHERE code = '${code}'`);
  await cp.reload();
  ok((await cp.locator("[data-testid=pay-popup]").count()) === 0 && (await cp.locator("[data-testid=locked-banner]").count()) === 0, "lunas → popup & watermark hilang");
  ok((await cp.request.get(`${apiG}/p/${id10}/web`)).headers()["x-fazt-preview"] === undefined, "lunas → foto asli tanpa watermark");
  const zip = await (await cp.request.get(`${BASE}${galleryPath.replace("/g/", "/api/g/")}/zip`)).body();
  ok(zip.slice(0, 2).toString() === "PK" && (zip.toString("latin1").match(/PK\x01\x02/g) || []).length === 5, "ZIP semua berisi 5 foto");
  const fav = await (await cp.request.get(`${BASE}${galleryPath.replace("/g/", "/api/g/")}/zip?f=loved`)).body();
  ok((fav.toString("latin1").match(/PK\x01\x02/g) || []).length === 1, "ZIP favorit berisi 1 foto");
  ok((await cp.request.get(`${BASE}/g/token-ngawur-123`)).status() === 404, "token galeri asal → 404");

  // ── 9. Pajak per kota ──
  await owner.goto(`${BASE}/admin/harga?kota=manado`);
  await owner.check("input[name=taxEnabled]");
  await owner.fill("input[name=taxRate]", "11");
  await owner.selectOption("select[name=pricesIncludeTax]", "0");
  await owner.getByRole("button", { name: "Simpan harga Manado" }).click();
  await owner.waitForSelector("text=Harga & pajak disimpan");
  await cp.goto(`${BASE}/kota/manado`);
  ok(await seen(cp.locator("text=Harga belum termasuk PPN 11%")), "catatan pajak tampil di pricelist");
  await book(cp, { date: day(5), time: "15:00", pkgText: "Personal 30 menit" });
  ok(await seen(cp.locator("[data-testid=invoice]", { hasText: "Rp399.600" })), "pajak eksklusif: 360.000 + 11% = Rp399.600");
  await owner.goto(`${BASE}/admin/harga?kota=manado`);
  await owner.uncheck("input[name=taxEnabled]");
  await owner.getByRole("button", { name: "Simpan harga Manado" }).click();
  await owner.waitForSelector("text=Harga & pajak disimpan");

  // ── 10. Hak akses & password ──
  const r = await ph.goto(`${BASE}/admin/harga`);
  ok(r.ok() && (await seen(ph.locator("h1", { hasText: "Tidak punya akses" }))), "fotografer ditolak membuka Harga");
  await ph.goto(`${BASE}/admin/akun`);
  await ph.fill("#current", "foto1234");
  await ph.fill("#next", "fotobaru9");
  await ph.fill("#confirm", "fotobaru9");
  await ph.getByRole("button", { name: "Ganti password" }).click();
  ok(await seen(ph.locator("text=Password diganti")), "ganti password tim (min. 8)");

  await camBrowser.close();
  ok(errors.length === 0, `tidak ada error JS di browser ${errors.length ? errors.join(" | ") : ""}`);
  await browser.close();
  console.log("\nSEMUA UJI LOLOS");
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
