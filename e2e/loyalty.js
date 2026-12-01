// Uji tab akun klien, kupon terima kasih setelah review, referral "ajak teman", keuangan & pencairan komisi.
//   BASE_URL=http://localhost:3000 node e2e/loyalty.js   (server uji, bukan produksi)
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
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }));

async function openBooking(page, { date, time, name, email, password, code }) {
  await page.goto(`${BASE}/kota/manado`);
  await page.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
  await page.waitForURL(/\/booking/);
  await page.fill("#date", date);
  await page.locator(`[data-slot="${time}"]`).click();
  await page.fill("#location", "Megamas");
  await page.fill("#name", name);
  await page.fill("#phone", "081234567890");
  if (email) {
    await page.fill("#email", email);
    await page.fill("#password", password);
  }
  if (code) {
    await page.getByLabel("Kode kupon").fill(code);
    await page.getByRole("button", { name: "Pakai" }).click();
  }
}
async function submit(page) {
  await page.getByRole("button", { name: "Kirim booking" }).click();
  await Promise.race([page.waitForURL(/\/b\/FZ-/, { timeout: 15000 }), page.locator("[data-sonner-toast]").first().waitFor({ timeout: 15000 })]).catch(() => {});
}

(async () => {
  const photo = path.join(OUT, `loyal-${RUN}.jpg`);
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: "#4a6fd1" } }).jpeg().toFile(photo);
  const browser = await chromium.launch();
  const errors = [];
  const page = async (vp = { width: 1280, height: 900 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  const owner = await page({ width: 1440, height: 900 });
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);

  // ── Pengaturan loyalti ──
  await owner.goto(`${BASE}/admin/kupon`);
  const loy = owner.locator("[data-testid=loyalty-settings]");
  await loy.locator("input[name=reviewCouponPercent]").fill("10");
  await loy.locator("input[name=referralFriendPercent]").fill("10");
  await loy.locator("input[name=referralRewardAmount]").fill("50000");
  await loy.getByRole("button", { name: "Simpan program loyalti" }).click();
  ok(await toast(owner, "Program loyalti disimpan"), "owner mengatur program loyalti (review 10%, teman 10%, kredit Rp50.000)");

  // ── Klien A: booking → sesi → review → kupon terima kasih ──
  const a = await page({ width: 430, height: 932 });
  await openBooking(a, { date: day(1), time: "09:00", name: `Ayu ${RUN}`, email: `ayu-${RUN.toLowerCase()}@uji.fazt.photo`, password: "rahasia88" });
  await submit(a);
  const codeA = a.url().split("/b/")[1];
  await owner.goto(`${BASE}/admin/bookings?q=${codeA}`);
  await owner.locator("tbody a").first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  const urlA = owner.url();
  const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
  const ownerName = require("child_process").execFileSync("psql", [DB, "-qtAc", `select name from "User" where email = '${ADMIN_EMAIL}'`]).toString().trim() || null;
  if (ownerName) {
    await owner.locator("select[name=photographerId]").selectOption({ label: ownerName });
    await owner.getByRole("button", { name: "Simpan penugasan" }).click();
    await toast(owner, "Fotografer");
  }
  await owner.getByRole("button", { name: "Konfirmasi tanpa DP" }).click();
  await toast(owner, "Status diperbarui");
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Sesi selesai tanpa QR (manual)" }).click();
  ok(await toast(owner, "Status diperbarui"), "sesi klien A selesai");

  await a.reload();
  const stage = a.locator("[data-testid=review-stage]");
  await stage.waitFor();
  await a.waitForTimeout(500);
  await a.getByRole("radio", { name: "5 bintang" }).click();
  await stage.locator("textarea").fill(`Seru banget, hasilnya cepat! ${RUN}`);
  await stage.getByRole("button", { name: "Kirim", exact: true }).click();
  ok(await seen(stage.locator("[data-testid=review-sent]"), 15000), "klien A mengirim review");
  ok(await seen(a.locator("[data-testid=review-reward]", { hasText: "TQ" }), 10000), "kupon terima kasih 10% langsung muncul di kartu review");
  await a.goto(`${BASE}/akun?tab=kupon`);
  ok(await seen(a.locator("[data-testid=my-coupons]", { hasText: "Terima kasih sudah review" })), "kupon review ada di tab Kupon");

  // ── Tab akun ──
  await a.goto(`${BASE}/akun`);
  ok(await seen(a.getByRole("tab", { name: /Sesi/ })) && (await a.getByRole("tab").count()) >= 4, "halaman akun klien memakai tab");
  await a.getByRole("tab", { name: "Ajak teman" }).click();
  const refCode = (await a.locator("[data-testid=referral-code]").innerText()).trim();
  ok(/^[A-Z]+[A-Z0-9]{3}$/.test(refCode), `klien A punya kode ajak teman (${refCode})`);
  ok(a.url().includes("tab=teman"), "tab aktif tersimpan di URL");

  // ── Klien B pakai link referral ──
  const b = await page();
  await b.goto(`${BASE}/?ref=${refCode}`);
  await b.waitForTimeout(500);
  await openBooking(b, { date: day(3), time: "13:00", name: `Budi ${RUN}`, email: `budi-${RUN.toLowerCase()}@uji.fazt.photo`, password: "rahasia88" });
  ok((await b.getByLabel("Kode kupon").inputValue()) === refCode, "kode teman otomatis terisi dari link ?ref=");
  await b.getByRole("button", { name: "Pakai" }).click();
  ok(await seen(b.locator("[data-testid=coupon-applied]", { hasText: "Rp83.000" })), "teman dapat diskon 10% (Rp83.000)");
  await submit(b);
  ok(await seen(b.locator("[data-testid=invoice]", { hasText: `kode teman ${refCode}` })), "invoice teman menampilkan diskon kode teman");
  const codeB = b.url().split("/b/")[1];

  await a.goto(`${BASE}/akun?tab=teman`);
  ok(await seen(a.locator("[data-testid=referral]", { hasText: "Menunggu DP" })), "pengajak melihat teman yang booking (menunggu DP)");

  // Klien A tidak bisa pakai kodenya sendiri.
  await openBooking(a, { date: day(9), time: "09:00", name: `Ayu ${RUN}`, code: refCode });
  ok(await toast(a, "milik sendiri"), "kode ajak teman milik sendiri ditolak");

  // DP teman masuk → pengajak dapat kredit.
  await owner.goto(`${BASE}/admin/bookings?q=${codeB}`);
  await owner.locator("tbody a").first().click();
  await owner.getByRole("button", { name: "Catat pembayaran" }).click();
  ok(await toast(owner, "Pembayaran tercatat"), "DP teman dicatat");
  await a.goto(`${BASE}/akun?tab=teman`);
  ok(await seen(a.locator("[data-testid=referral]", { hasText: "+Rp50.000 kredit" })), "pengajak dapat kredit Rp50.000");
  await a.goto(`${BASE}/akun?tab=kupon`);
  ok(await seen(a.locator("[data-testid=my-coupons]", { hasText: "Kredit ajak teman" })), "kupon kredit ajak teman muncul di tab Kupon");

  // ── Keuangan & pencairan ──
  await owner.goto(urlA);
  await owner.locator("input[type=file][accept^=image]").setInputFiles(photo);
  await owner.waitForSelector("text=1/1 terupload.", { timeout: 30000 });
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Approve & terbitkan galeri" }).click();
  ok(await toast(owner, "Status diperbarui"), "galeri klien A terbit → komisi fotografer terhitung");

  await owner.goto(`${BASE}/admin/keuangan`);
  ok(await seen(owner.locator("[data-testid=finance-kpis]", { hasText: "Uang masuk" })), "halaman Keuangan: ringkasan bulanan");
  const csv = await owner.request.get(`${BASE}/api/admin/keuangan?bulan=${new Date().toISOString().slice(0, 7)}`);
  ok(csv.ok() && (await csv.text()).includes("uang_masuk"), "ekspor CSV keuangan");

  if (ownerName) {
    await owner.goto(`${BASE}/fotografer/profil`);
    await owner.fill("input[name=bankName]", "BCA");
    await owner.fill("input[name=bankAccount]", "1234567890");
    await owner.fill("input[name=bankHolder]", ownerName);
    await owner.getByRole("button", { name: "Simpan profil" }).click();
    await toast(owner, "Profil disimpan");
    await owner.goto(`${BASE}/fotografer/pendapatan`);
    ok(await seen(owner.locator("text=Belum dicairkan")), "portal fotografer: halaman Pendapatan");
    const pending = await owner.locator("text=sedang diproses tim finance").count();
    if (!pending) {
      owner.once("dialog", (d) => d.accept());
      await owner.getByRole("button", { name: /Ajukan pencairan/ }).click();
      ok(await toast(owner, "Pengajuan"), "fotografer mengajukan pencairan komisi");
    }
    await owner.goto(`${BASE}/admin/keuangan`);
    const req = owner.locator("[data-testid=payout-requests] li", { hasText: ownerName });
    ok(await seen(req), "admin melihat pengajuan pencairan + rekening");
    await req.locator("input[name=reference]").fill(`TRF-${RUN}`);
    await req.getByRole("button", { name: "Sudah ditransfer" }).click();
    ok(await toast(owner, "ditandai sudah ditransfer"), "admin menandai pencairan sudah ditransfer");
    await owner.goto(`${BASE}/fotografer/pendapatan`);
    ok(await seen(owner.locator("[data-testid=payout-history]", { hasText: `TRF-${RUN}` })), "fotografer melihat riwayat pencairan + referensi");
  }

  await owner.goto(`${BASE}/admin/keuangan`);
  await owner.screenshot({ path: path.join(OUT, "keuangan.png"), fullPage: true });
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI LOYALTI & KEUANGAN LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
