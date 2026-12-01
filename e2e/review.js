// Uji review kartu pos → pesawat kertas → globe, moderasi admin, testimoni di website.
//   BASE_URL=http://localhost:3000 node e2e/review.js   (server uji, bukan produksi)
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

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

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = async (vp = { width: 1280, height: 900 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  const owner = await page();
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);

  const client = await page({ width: 430, height: 932 });
  const name = `Rina ${RUN} Santoso`;
  await client.goto(`${BASE}/kota/manado`);
  await client.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
  await client.waitForURL(/\/booking/);
  await client.fill("#date", day(1));
  await client.locator(`[data-slot="10:00"]`).click();
  await client.fill("#location", "Pantai Malalayang");
  await client.fill("#name", name);
  await client.fill("#phone", "081234567890");
  await client.fill("#email", `review-${RUN.toLowerCase()}@uji.fazt.photo`);
  await client.fill("#password", "rahasia88");
  await client.getByRole("button", { name: "Kirim booking" }).click();
  await client.waitForURL(/\/b\/FZ-/);
  const code = client.url().split("/b/")[1];
  ok(!(await client.locator("[data-testid=review-section]").count()), "review belum muncul sebelum sesi");

  // Tim konfirmasi & tandai sesi selesai (jalur manual).
  await owner.goto(`${BASE}/admin/bookings?q=${code}`);
  await owner.locator("tbody a").first().click();
  await owner.waitForURL(/\/admin\/bookings\/.+/);
  await owner.getByRole("button", { name: "Konfirmasi tanpa DP" }).click();
  await toast(owner, "Status diperbarui");
  await owner.reload();
  owner.once("dialog", (d) => d.accept());
  await owner.getByRole("button", { name: "Sesi selesai tanpa QR (manual)" }).click();
  ok(await toast(owner, "Status diperbarui"), "sesi selesai");

  await client.reload();
  const stage = client.locator("[data-testid=review-stage]");
  ok(await seen(stage.locator("text=Tim Fazt · Manado")), "kartu pos review muncul setelah sesi, tujuan Tim Fazt Manado");
  await client.waitForTimeout(800);
  await stage.getByRole("button", { name: "Kirim", exact: true }).click();
  ok(await toast(client, "Pilih bintang"), "wajib pilih bintang");
  await client.getByRole("radio", { name: "5 bintang" }).click();
  ok(await seen(stage.locator("text=Luar biasa!")), "label rating berubah");
  await stage.locator("textarea").fill(`Fotografernya ramah, hasilnya cepat banget besoknya sudah jadi! ${RUN}`);
  await stage.getByRole("button", { name: "Kirim", exact: true }).click();
  await client.waitForTimeout(1500);
  await stage.screenshot({ path: path.join(OUT, "review-flight.png") });
  ok(await seen(stage.locator("text=Mendarat di Fazt Manado"), 15000), "pesawat kertas mendarat di Fazt Manado");
  ok(await seen(stage.locator("[data-testid=review-sent]", { hasText: "Terkirim ke Tim Fazt Manado" })), "konfirmasi review terkirim");
  await client.waitForTimeout(600);
  await stage.screenshot({ path: path.join(OUT, "review-landed.png") });
  await client.reload();
  ok(await seen(client.locator("[data-testid=review-sent]")), "setelah reload, review tersimpan (bisa diedit)");

  // Admin: tampilkan di website + balas.
  await owner.goto(`${BASE}/admin/review`);
  const card = owner.locator("[data-testid=admin-review]", { hasText: RUN });
  ok(await seen(card), "review masuk ke halaman admin Review klien");
  await card.getByRole("button", { name: /Tampilkan di website/ }).click();
  ok(await seen(card.locator("text=Tampil · sembunyikan")), "admin menampilkan review di website");
  await card.locator("textarea[name=reply]").fill("Terima kasih Rina, sampai jumpa di sesi berikutnya!");
  await card.getByRole("button", { name: "Balas" }).click();
  ok(await toast(owner, "Balasan disimpan"), "admin membalas review");
  const visitor = await page();
  await visitor.goto(`${BASE}/`);
  const t = visitor.locator("[data-testid=testimonials]");
  ok(await seen(t.locator(`text=Rina S.`)), "testimoni tampil di landing dengan nama disingkat");
  ok(await seen(t.locator("text=sampai jumpa di sesi berikutnya")), "balasan tim tampil di bawah testimoni");
  await visitor.goto(`${BASE}/kota/manado`);
  ok(await seen(visitor.locator("[data-testid=testimonials]", { hasText: RUN })), "testimoni juga tampil di halaman kota");

  // Edit & kirim ulang → perlu dipilih ulang oleh tim.
  await client.getByRole("button", { name: "Edit & kirim ulang" }).click();
  await stage.locator("textarea").fill(`Edit: mantap sekali, recommended! ${RUN}`);
  await stage.getByRole("button", { name: "Kirim", exact: true }).click();
  ok(await seen(stage.locator("text=Mendarat di Fazt Manado"), 15000), "edit & kirim ulang terbang lagi");
  await visitor.goto(`${BASE}/`);
  ok(!(await visitor.locator("[data-testid=testimonials]", { hasText: RUN }).count()), "review yang diedit disembunyikan sampai dipilih ulang");

  await owner.goto(`${BASE}/admin`);
  ok(await seen(owner.locator("[data-testid=kpis]", { hasText: "Rating klien" })), "dashboard menampilkan rating klien");
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI REVIEW LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
