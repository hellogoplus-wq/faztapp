// Uji email notifikasi + OTP lupa password + auto-tone preset Lightroom (HALD).
// Server uji harus dijalankan dengan EMAIL_TRANSPORT=log.
//   BASE_URL=http://localhost:3000 node e2e/autotone-email.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const OUT = path.join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toUpperCase();
const OFF = 400 + Math.floor(Math.random() * 5000);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }));
const waitFor = async (fn, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 300));
  }
  return fn();
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = async (vp = { width: 1360, height: 900 }) => {
    const p = await (await browser.newContext({ viewport: vp, acceptDownloads: true })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  const owner = await page();
  await owner.goto(`${BASE}/admin/login`);
  ok(await seen(owner.getByRole("link", { name: "Lupa password?" })), "login tim punya link Lupa password");
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);

  // ── Status sistem (owner) ──
  const health = owner.locator("[data-testid=system-health]");
  ok(await seen(health.locator("[data-testid=health-database]", { hasText: "Online" }), 20000), "dashboard owner: database online");
  ok(await seen(health.locator("[data-testid=health-email]", { hasText: "Mode uji" })), "dashboard owner: status email (SMTP)");
  ok(await seen(health.locator("[data-testid=health-storage]", { hasText: "Online" })), "dashboard owner: storage online (tulis/baca)");
  ok(await seen(health.locator("[data-testid=storage-capacity]", { hasText: "terpakai" })), "dashboard owner: kapasitas storage");
  await owner.screenshot({ path: path.join(OUT, "status-sistem.png") });

  // ── Email ──
  await owner.goto(`${BASE}/admin/email`);
  ok(await seen(owner.locator("[data-testid=email-status]", { hasText: "Aktif" })), "menu Email: status pengiriman aktif");
  await owner.getByRole("button", { name: "Kirim email tes" }).click();
  ok(await toast(owner, "Email tes terkirim"), "kirim email tes");

  // Booking klien baru → email booking + DP.
  const client = await page({ width: 430, height: 932 });
  const email = `otp-${RUN.toLowerCase()}@uji.fazt.photo`;
  await client.goto(`${BASE}/kota/manado`);
  await client.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
  await client.waitForURL(/\/booking/);
  await client.fill("#date", day(1));
  await client.locator(`[data-slot="10:00"]`).click();
  await client.fill("#location", "Bunaken");
  await client.fill("#name", `Dewi ${RUN}`);
  await client.fill("#phone", "081234567890");
  await client.fill("#email", email);
  await client.fill("#password", "rahasia88");
  await client.getByRole("button", { name: "Kirim booking" }).click();
  await client.waitForURL(/\/b\/FZ-/);
  const code = client.url().split("/b/")[1];
  const subj = await waitFor(() => sql(`select subject from "EmailLog" where "to"='${email}' and kind='bookingCreated' limit 1`));
  ok(subj.includes(code) && subj.includes("DP"), "email booking diterima + instruksi DP terkirim ke klien");

  // ── OTP lupa password (klien) ──
  const anon = await page({ width: 430, height: 932 });
  await anon.goto(`${BASE}/masuk`);
  await anon.getByRole("link", { name: "Lupa password?" }).click();
  await anon.waitForURL(/lupa-password/);
  await anon.fill("#rp-email", email);
  await anon.getByRole("button", { name: "Kirim kode OTP" }).click();
  ok(await toast(anon, "kode 6 angka sudah dikirim"), "permintaan OTP");
  const body = await waitFor(() => sql(`select body from "EmailLog" where "to"='${email}' and kind='otp' order by "createdAt" desc limit 1`));
  const otp = (body.match(/\b\d{6}\b/) || [])[0];
  ok(!!otp, "email OTP berisi kode 6 angka");
  ok(!sql(`select "codeHash" from "PasswordReset" where email='${email}' limit 1`).includes(otp), "kode OTP disimpan sebagai hash, bukan teks asli");
  await anon.fill("#rp-code", otp === "000000" ? "111111" : "000000");
  await anon.fill("#rp-pass", "passwordBaru9");
  await anon.getByRole("button", { name: "Simpan password baru" }).click();
  ok(await toast(anon, "Kode salah"), "kode OTP salah ditolak");
  await anon.fill("#rp-code", otp);
  await anon.getByRole("button", { name: "Simpan password baru" }).click();
  await anon.waitForURL(`${BASE}/akun`, { timeout: 10000 });
  ok(true, "kode benar → password baru tersimpan & langsung masuk akun");
  const relog = await page();
  await relog.goto(`${BASE}/masuk`);
  await relog.fill("#email", email);
  await relog.fill("#password", "passwordBaru9");
  await relog.getByRole("button", { name: "Masuk" }).click();
  ok(await relog.waitForURL(/\/akun/, { timeout: 10000 }).then(() => true, () => false), "login dengan password baru berhasil");

  // OTP untuk email yang tidak terdaftar: jawaban sama, tidak ada email terkirim.
  const ghost = `tidak-ada-${RUN.toLowerCase()}@uji.fazt.photo`;
  await anon.goto(`${BASE}/admin/lupa-password`);
  await anon.fill("#rp-email", ghost);
  await anon.getByRole("button", { name: "Kirim kode OTP" }).click();
  ok(await toast(anon, "Jika email terdaftar"), "email tak terdaftar dapat jawaban yang sama (tidak bocor)");
  ok(sql(`select count(*) from "EmailLog" where "to"='${ghost}'`) === "0", "tidak ada email dikirim ke alamat tak terdaftar");

  // ── Auto-tone preset ──
  await owner.goto(`${BASE}/admin/preset`);
  await owner.getByText("Cara 2 (lanjutan): HALD").click();
  const [dl] = await Promise.all([owner.waitForEvent("download"), owner.getByRole("link", { name: /Download HALD/ }).click()]);
  const haldPath = path.join(OUT, `hald-${RUN}.png`);
  await dl.saveAs(haldPath);
  const meta = await sharp(haldPath).metadata();
  ok(meta.width === 512 && meta.height === 512, "download HALD 512×512");
  // "Lightroom": warna hangat + saturasi.
  const graded = path.join(OUT, `hald-graded-${RUN}.png`);
  await sharp(haldPath).modulate({ saturation: 1.35 }).linear([1.12, 1.0, 0.85], [8, 0, -6]).png().toFile(graded);
  const add = owner.locator("section", { hasText: "Tambah preset" }).last();
  await add.locator("input[name=name]").fill(`Fazt Warm ${RUN}`);
  await add.locator("input[name=file]").setInputFiles(graded);
  await add.getByLabel("Preset default").check();
  await add.getByRole("button", { name: /Buat preset/ }).click();
  ok(await toast(owner, "dibuat"), "preset dari HALD hasil 'Lightroom' dibuat");
  await owner.reload();
  const card = owner.locator("[data-testid=preset]", { hasText: `Fazt Warm ${RUN}` });
  ok(await seen(card.locator("img[alt^='Pratinjau']")), "pratinjau sebelum | sesudah tampil");
  const sample = path.join(OUT, `sample-${RUN}.jpg`);
  await sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r: 110, g: 120, b: 130 } } }).jpeg().toFile(sample);
  await card.locator("input[type=file][aria-label^='Foto untuk mencoba']").setInputFiles(sample);
  ok(await seen(card.locator("[data-testid=try-compare]"), 20000), "coba preset di foto sendiri (slider sebelum/sesudah)");

  // Upload foto ke galeri dengan auto-tone.
  await owner.goto(`${BASE}/admin/bookings?q=${code}`);
  await owner.locator("tbody a").first().click();
  await owner.getByRole("button", { name: "Konfirmasi tanpa DP" }).click();
  await toast(owner, "Status diperbarui");
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Sesi selesai tanpa QR (manual)" }).click();
  await toast(owner, "Status diperbarui");
  await owner.reload();
  const sel = owner.locator("select[id^=preset-]");
  ok((await sel.locator("option:checked").innerText()).includes(`Fazt Warm ${RUN}`), "uploader otomatis memilih preset default");
  await owner.locator("input[type=file][accept^=image]").first().setInputFiles(sample);
  await owner.waitForSelector("text=1/1 terupload.", { timeout: 60000 });
  const presetId = sql(`select p."presetId" from "Photo" p join "Gallery" g on g.id=p."galleryId" join "Booking" b on b.id=g."bookingId" where b.code='${code}'`);
  ok(!!presetId, "foto tersimpan dengan tanda auto-tone");
  const token = sql(`select g.token from "Gallery" g join "Booking" b on b.id=g."bookingId" where b.code='${code}'`);
  const photoId = sql(`select p.id from "Photo" p join "Gallery" g on g.id=p."galleryId" where g.token='${token}'`);
  const img = await owner.request.get(`${BASE}/api/g/${token}/p/${photoId}/web`);
  const st = await sharp(await img.body()).stats();
  const [r, , b] = st.channels.map((c) => c.mean);
  ok(r - b - (110 - 130) > 25, `warna preset (hangat) diterapkan: R ${Math.round(r)} vs B ${Math.round(b)} (asli 110 vs 130)`);

  // Galeri terbit → email galeri ke klien.
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Approve & terbitkan galeri" }).click();
  await toast(owner, "Status diperbarui");
  ok(!!(await waitFor(() => sql(`select id from "EmailLog" where "to"='${email}' and kind='galleryReady' limit 1`))), "email 'foto kamu sudah jadi' terkirim saat galeri terbit");
  await owner.goto(`${BASE}/admin/email`);
  ok(await seen(owner.locator("[data-testid=email-log]", { hasText: email })), "log email tampil di panel");

  // Bersihkan preset uji supaya tidak jadi default di uji lain.
  sql(`delete from "ColorPreset" where name='Fazt Warm ${RUN}'`);
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI EMAIL, OTP & AUTO-TONE LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
