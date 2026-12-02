// Uji SEO, data untuk AI agent, dan marketing (pixel + consent, atribusi UTM, Lead/Purchase, laporan sumber).
//   BASE_URL=http://localhost:3000 node e2e/seo-marketing.js   (server uji)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const OFF = 400 + Math.floor(Math.random() * 5000);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }));
const ld = async (page) => (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => [].concat(JSON.parse(t)));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // Script pixel pihak ketiga diganti stub (tanpa internet); pemanggilan fbq/gtag tetap tercatat di antrean.
  await ctx.route(/connect\.facebook\.net|googletagmanager\.com|analytics\.tiktok\.com/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
  const req = (p) => page.request.get(`${BASE}${p}`);

  // ── SEO teknis ──
  const robots = await (await req("/robots.txt")).text();
  ok(robots.includes("Disallow: /admin") && robots.includes("Disallow: /akun") && robots.includes("Disallow: /g/"), "robots.txt menutup area pribadi");
  ok(robots.includes("ClaudeBot") && robots.includes("GPTBot") && robots.includes("PerplexityBot"), "robots.txt mengizinkan crawler AI");
  ok(/Sitemap: http.+\/sitemap\.xml/.test(robots), "robots.txt menunjuk sitemap");
  const sitemap = await (await req("/sitemap.xml")).text();
  ok(sitemap.includes("/kota/manado") && sitemap.includes("/faq") && sitemap.includes("/portfolio"), "sitemap.xml berisi kota, portfolio, FAQ");

  await page.goto(`${BASE}/`);
  ok((await page.title()) === "Fazt Photo – Foto Sekarang, Besok Jadi!", "judul beranda: Fazt Photo – Foto Sekarang, Besok Jadi!");
  ok(/^Jasa fotografer di (Manado|\d+ kota di Indonesia)( & \d+ kota di luar negeri)?:/.test((await page.locator('meta[name="description"]').getAttribute("content")) ?? ""), "deskripsi beranda menyebut kota / jumlah kota");
  ok(!!(await page.locator('meta[name="description"]').getAttribute("content"))?.includes("galeri siap download besok"), "meta description beranda");
  ok(!!(await page.locator('meta[property="og:image"]').getAttribute("content")), "OpenGraph image beranda");
  ok(/^https?:\/\/[^/]+\/?$/.test((await page.locator('link[rel="canonical"]').getAttribute("href")) ?? ""), "canonical beranda");
  const homeLd = await ld(page);
  ok(homeLd.some((x) => x["@type"] === "Organization") && homeLd.some((x) => x["@type"] === "WebSite"), "JSON-LD Organization + WebSite");

  await page.goto(`${BASE}/kota/manado`);
  ok((await page.title()).includes("Fotografer Manado"), "judul halaman kota: 'Fotografer Manado …'");
  const cityLd = await ld(page);
  const biz = cityLd.find((x) => x["@type"] === "ProfessionalService");
  ok(biz && biz.geo && biz.geo.latitude && biz.hasOfferCatalog.itemListElement.length > 0, "JSON-LD bisnis lokal: geo GPS + katalog harga");
  ok(cityLd.some((x) => x["@type"] === "BreadcrumbList"), "JSON-LD breadcrumb");
  ok((await page.locator('link[rel="canonical"]').getAttribute("href"))?.endsWith("/kota/manado"), "canonical halaman kota");
  const og = await req("/kota/manado/opengraph-image");
  const ogMeta = await sharp(await og.body()).metadata();
  ok(og.ok() && ogMeta.width === 1200 && ogMeta.height === 630, "gambar share kota 1200×630");

  await page.goto(`${BASE}/portfolio?kota=manado`);
  ok((await page.locator('link[rel="canonical"]').getAttribute("href"))?.endsWith("/portfolio?kota=manado"), "canonical portfolio per kota");
  await page.goto(`${BASE}/faq`);
  ok((await ld(page)).some((x) => x["@type"] === "FAQPage"), "JSON-LD FAQPage");
  await page.goto(`${BASE}/masuk`);
  ok((await page.locator('meta[name="robots"]').getAttribute("content"))?.includes("noindex"), "halaman login tidak diindeks");

  // ── AI agent ──
  const llms = await (await req("/llms.txt")).text();
  ok(llms.startsWith("# Fazt Photo") && llms.includes("Manado") && llms.includes("24 jam"), "llms.txt ringkasan untuk AI");
  const full = await (await req("/llms-full.txt")).text();
  ok(full.includes("## Pricelist Manado") && full.includes("## FAQ") && /Rp\d/.test(full), "llms-full.txt: pricelist & FAQ lengkap");
  const cat = await req("/api/public/catalog");
  const json = await cat.json();
  ok(cat.headers()["access-control-allow-origin"] === "*" && json.cities.find((c) => c.slug === "manado").services[0].packages[0].priceIDR > 0, "katalog JSON publik untuk agent (CORS)");
  ok(!JSON.stringify(json).includes("@uji.fazt.photo"), "katalog JSON tidak memuat data pribadi");
  const pkg = json.cities.find((c) => c.slug === "manado").services[1].packages[0];
  await page.goto(`${pkg.bookingUrl}&tanggal=${day(1)}&jam=16:00`);
  ok((await page.locator("#date").inputValue()) === day(1) && (await page.locator('[data-slot="16:00"]').getAttribute("aria-checked")) === "true", "link booking dari agent terisi otomatis (tanggal & jam)");

  // ── Marketing ──
  const owner = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);
  await owner.goto(`${BASE}/admin/marketing`);
  await owner.fill("input[name=metaPixelId]", "abc");
  await owner.getByRole("button", { name: "Simpan" }).click();
  ok(await toast(owner, "Meta Pixel ID (angka) tidak valid"), "ID pixel salah ditolak");
  await owner.fill("input[name=metaPixelId]", "123456789012345");
  await owner.fill("input[name=ga4Id]", "G-TEST1234");
  await owner.getByRole("button", { name: "Simpan" }).click();
  ok(await toast(owner, "Pengaturan marketing disimpan"), "owner mengisi Meta Pixel & GA4");

  try {
    const v = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await v.context().route(/connect\.facebook\.net|googletagmanager\.com|analytics\.tiktok\.com/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
    v.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
    await v.goto(`${BASE}/kota/manado?utm_source=instagram&utm_medium=paid_social&utm_campaign=uji-${RUN}`);
    ok(await seen(v.locator("[data-testid=cookie-consent]")), "banner persetujuan cookie muncul");
    ok(!(await v.evaluate(() => typeof window.fbq === "function")), "pixel belum aktif sebelum setuju");
    await v.getByRole("button", { name: "Setuju" }).click();
    await v.waitForFunction(() => typeof window.fbq === "function" && typeof window.gtag === "function");
    const calls = await v.evaluate(() => window.fbq.queue.map((q) => [q[0], q[1]].join(":")));
    ok(calls.includes("init:123456789012345") && calls.includes("track:ViewContent"), "setelah setuju: Meta Pixel aktif + ViewContent");
    // Booking dari iklan Instagram.
    await v.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
    await v.waitForURL(/\/booking/);
    await v.fill("#date", day(2));
    await v.locator(`[data-slot="09:00"]`).click();
    await v.fill("#location", "Malalayang");
    await v.fill("#name", `Iklan ${RUN}`);
    await v.fill("#phone", "081234567890");
    await v.fill("#email", `iklan-${RUN}@uji.fazt.photo`);
    await v.fill("#password", "rahasia88");
    await v.getByRole("button", { name: "Kirim booking" }).click();
    await v.waitForURL(/\/b\/FZ-/);
    const code = v.url().split("/b/")[1];
    await v.waitForFunction(() => window.fbq.queue.some((q) => q[1] === "Lead"));
    const lead = await v.evaluate(() => window.fbq.queue.find((q) => q[1] === "Lead"));
    ok(lead[3]?.eventID === `lead-${code}` && lead[2].value > 0, "event Lead + nilai booking + eventID (dedup dengan server)");
    const ic = await v.evaluate(() => window.dataLayer.some((d) => d[0] === "event" && d[1] === "begin_checkout"));
    ok(ic, "GA4 begin_checkout saat buka form booking");
    const attr = JSON.parse(sql(`select attribution::text from "Booking" where code='${code}'`));
    ok(attr.last.utm_campaign === `uji-${RUN}` && attr.consent === "granted", "sumber iklan (UTM) tersimpan di booking");

    // DP dikonfirmasi → Purchase (server) ditandai sekali.
    await owner.goto(`${BASE}/admin/bookings?q=${code}`);
    await owner.locator("tbody a").first().click();
    await owner.getByRole("button", { name: "Catat pembayaran" }).click();
    ok(await toast(owner, "Pembayaran tercatat"), "DP dicatat");
    await new Promise((r) => setTimeout(r, 1000));
    ok(sql(`select "convertedAt" is not null from "Booking" where code='${code}'`) === "t", "Purchase dari server ditandai saat DP masuk (sekali)");

    await owner.goto(`${BASE}/admin/marketing`);
    const row = owner.locator("[data-testid=source-report] tr", { hasText: `uji-${RUN}` });
    ok(await seen(row) && (await row.innerText()).includes("instagram") && (await row.innerText()).includes("100%"), "laporan sumber booking: Instagram Ads, kampanye, konversi 100%");
    ok((await owner.locator("[data-testid=utm-link]").innerText()).includes("utm_source="), "pembuat link kampanye UTM");

    // Halaman pribadi tidak memuat pixel.
    await v.goto(`${BASE}/b/${code}`);
    await v.goto(`${BASE}/admin/login`);
    ok(!(await v.evaluate(() => typeof window.fbq === "function")), "pixel tidak dimuat di halaman panel");
  } finally {
    // Kembalikan pengaturan supaya banner cookie tidak mengganggu uji lain.
    sql(`delete from "AppSetting" where key='marketing'`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI SEO, AI AGENT & MARKETING LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
