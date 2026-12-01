// Uji pemilih kota (atas, maks 8 + kota lainnya), /kota dengan peta, halaman kota (hero, ganti kota, SEO).
//   BASE_URL=http://localhost:3000 node e2e/cities.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const OUT = path.join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};

(async () => {
  // 9 kota uji supaya total kota pasti > 8.
  const ids = [];
  for (let i = 0; i < 9; i++) {
    const id = `ck${i}${RUN}`;
    ids.push(id);
    sql(`insert into "City"(id, slug, name, latitude, longitude, province, "updatedAt") values ('${id}', 'uji-${i}-${RUN}', 'Ujikota ${i} ${RUN}', ${-6 - i * 0.3}, ${107 + i}, 'Provinsi Uji', now())`);
  }
  const total = Number(sql(`select count(*) from "City" where active`));
  const hero = path.join(OUT, `hero-${RUN}.jpg`);
  await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#3a6ea5" } }).jpeg().toFile(hero);
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp = { width: 1360, height: 900 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  try {
    const v = await ctx();
    await v.goto(`${BASE}/`);
    const kota = v.locator("#kota");
    const yKota = (await kota.boundingBox()).y, yCara = (await v.locator("#cara-kerja").boundingBox()).y;
    ok(yKota < yCara, "pilihan kota ada di atas (di hero beranda)");
    ok((await kota.locator("[data-testid=city-list] > a[href^='/kota/']").count()) === 8, "maksimal 8 kota tampil");
    const more = kota.locator("[data-testid=more-cities]");
    ok((await more.innerText()).includes(`+${total - 8} kota lainnya`), `tombol "+${total - 8} kota lainnya"`);
    await kota.getByLabel("Cari kota").fill(`Ujikota 3 ${RUN}`);
    ok(await seen(kota.locator("[data-testid=city-list] a", { hasText: `Ujikota 3 ${RUN}` })), "cari kota di luar 8 teratas tetap ketemu");
    await kota.getByLabel("Cari kota").fill("");
    await more.click();
    await v.waitForURL(/\/kota$/);
    ok((await v.title()).includes("Jasa Fotografer"), "halaman /kota (daftar semua kota)");
    ok((await v.locator("[data-testid=map-city]").count()) >= 9, "peta Indonesia menampilkan titik kota");
    await v.locator(`[data-testid=map-city][href='/kota/uji-2-${RUN}'] circle`).click();
    await v.waitForURL(new RegExp(`/kota/uji-2-${RUN}`));
    ok(true, "klik titik di peta → halaman kota");
    ok(await seen(v.locator("[data-testid=city-soon]")), "kota tanpa paket: 'segera hadir'");
    ok((await v.locator('meta[name="robots"]').getAttribute("content"))?.includes("noindex"), "kota tanpa paket di-noindex (SEO)");

    // ── Owner upload hero Manado ──
    const owner = await ctx();
    await owner.goto(`${BASE}/admin/login`);
    await owner.fill("#email", ADMIN_EMAIL);
    await owner.fill("#password", ADMIN_PASSWORD);
    await owner.click("button[type=submit]");
    await owner.waitForURL(`${BASE}/admin`);
    await owner.goto(`${BASE}/admin/kota`);
    await owner.locator("summary", { hasText: "/kota/manado" }).click();
    const card = owner.locator("form", { has: owner.locator("input[name=name][value='Manado']") });
    await card.locator("input[name=province]").fill("Sulawesi Utara");
    await card.locator("input[name=hero]").setInputFiles(hero);
    await card.getByRole("button", { name: "Simpan kota" }).click();
    ok(await seen(owner.locator("[data-sonner-toast]", { hasText: "Kota disimpan" }), 20000), "owner upload foto hero + provinsi kota");

    const m = await ctx({ width: 430, height: 932 });
    await m.goto(`${BASE}/kota/manado`);
    ok((await m.title()).startsWith("Jasa Fotografer Manado"), "judul SEO: 'Jasa Fotografer Manado …'");
    ok((await m.getByRole("heading", { level: 1 }).innerText()).trim() === "Jasa Fotografer Manado", "H1 memuat kata kunci");
    const heroImg = m.locator("[data-testid=city-hero] img");
    ok(await seen(heroImg), "foto hero tampil di halaman kota");
    ok((await m.request.get(new URL(await heroImg.getAttribute("src"), BASE).href)).ok(), "file hero bisa dimuat");
    const ld = (await m.locator('script[type="application/ld+json"]').allInnerTexts()).join(" ");
    ok(ld.includes('"FAQPage"') && ld.includes("Sulawesi Utara") && ld.includes('"BreadcrumbList"'), "JSON-LD: bisnis lokal + provinsi + FAQ + breadcrumb");
    ok(await seen(m.locator("[data-testid=city-seo]", { hasText: "Berapa harga jasa fotografer di Manado" })), "FAQ khusus kota");
    ok(await seen(m.locator("[data-testid=other-cities] a").first()), "link ke kota lain (internal link)");
    await m.locator("[data-testid=city-switcher] button").click();
    await m.getByLabel("Cari kota lain").fill(`Ujikota 5 ${RUN}`);
    await m.locator("[data-testid=city-switcher] a", { hasText: `Ujikota 5 ${RUN}` }).click();
    await m.waitForURL(new RegExp(`/kota/uji-5-${RUN}`));
    ok(true, "ganti kota dari halaman kota (cari + pilih)");
    const og = await m.request.get(`${BASE}/kota/manado/opengraph-image`);
    ok(og.ok() && (og.headers()["content-type"] || "").includes("image/png"), "preview link kota memakai foto hero");
    const sm = await (await m.request.get(`${BASE}/sitemap.xml`)).text();
    ok(sm.includes("/kota</loc>") && !sm.includes(`uji-1-${RUN}`), "sitemap: /kota ada, kota tanpa paket tidak dimasukkan");
    await m.goto(`${BASE}/kota/manado`);
    await m.screenshot({ path: path.join(OUT, "kota-manado.png") });
  } finally {
    sql(`delete from "City" where id in (${ids.map((i) => `'${i}'`).join(",")})`);
    sql(`update "City" set "heroKey"=null, province=null where slug='manado'`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI KOTA LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
