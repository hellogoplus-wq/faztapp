// Uji album internal: tidak tampil di landing//portfolio/sitemap, butuh password untuk melihat, staf bisa lihat langsung.
//   BASE_URL=http://localhost:3000 node e2e/album-internal.js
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
const ok = (c, m) => { if (!c) throw new Error("GAGAL: " + m); console.log("✓", m); };

(async () => {
  const files = [];
  for (const [i, c] of ["#8e44ad", "#16a085"].entries()) {
    const f = path.join(OUT, `internal-${RUN}-${i + 1}.jpg`);
    await sharp({ create: { width: 1200, height: 900, channels: 3, background: c } }).jpeg().toFile(f);
    files.push(f);
  }
  sql(`delete from "PortfolioAlbum" where title like 'Internal Uji %'`);
  const browser = await chromium.launch();
  const errors = [];
  const admin = await (await browser.newContext()).newPage();
  admin.on("pageerror", (e) => errors.push(e.message));
  await admin.goto(`${BASE}/admin/login`);
  await admin.fill("#email", ADMIN_EMAIL);
  await admin.fill("#password", ADMIN_PASSWORD);
  await admin.click("button[type=submit]");
  await admin.waitForURL(/\/admin(?!\/login)/);
  let albumId;
  try {
    await admin.goto(`${BASE}/admin/portfolio`);
    if (!(await admin.locator("[data-testid=album-form] input[name=title]").first().isVisible())) await admin.getByText("+ Album baru").click();
    const form = admin.locator("[data-testid=album-form]").first();
    await form.locator("input[name=title]").fill(`Internal Uji ${RUN}`);
    await form.locator("input[name=internal]").check();
    await form.locator("button[type=submit]").click();
    ok(await seen(admin.getByText("wajib punya password lihat")), "album internal tanpa password ditolak");
    await form.locator("input[name=viewPassword]").fill("intern2026");
    await form.locator("button[type=submit]").click();
    await admin.waitForURL(/\/admin\/portfolio\/album\//);
    albumId = admin.url().split("/").pop();
    const slug = sql(`select slug from "PortfolioAlbum" where id='${albumId}'`);
    ok(sql(`select internal::text||'|'||featured::text||'|'||("viewHash" like '$2%')::text from "PortfolioAlbum" where id='${albumId}'`) === "true|false|true", "tersimpan: internal, tidak di landing, password lihat di-hash");
    ok(await seen(admin.locator("[data-testid=album-share]")), "admin: panel bagikan link album internal");
    await admin.setInputFiles("input[type=file]", files);
    await admin.locator("[data-testid=album-items] figure").nth(1).waitFor({ timeout: 30000 });
    const item = sql(`select id from "PortfolioItem" where "albumId"='${albumId}' order by sort limit 1`);
    ok((await admin.request.get(`${BASE}/api/portfolio/m/${item}/thumb`)).status() === 200, "staf login melihat foto tanpa password");

    // Publik: tidak tampil di mana pun
    const pubCtx = await browser.newContext();
    const pub = await pubCtx.newPage();
    pub.on("pageerror", (e) => errors.push(e.message));
    await pub.goto(`${BASE}/`);
    ok((await pub.locator(`a[href*="/portfolio/album/${slug}"]`).count()) === 0, "tidak tampil di landing page");
    await pub.goto(`${BASE}/portfolio`);
    ok((await pub.locator(`a[href*="/portfolio/album/${slug}"]`).count()) === 0, "tidak tampil di /portfolio");
    ok(!(await (await pub.request.get(`${BASE}/sitemap.xml`)).text()).includes(slug), "tidak ada di sitemap");

    // Link langsung: terkunci
    await pub.goto(`${BASE}/portfolio/album/${slug}`);
    ok(await seen(pub.locator("[data-testid=album-view-lock]")), "link album: layar password");
    ok((await pub.locator("img[src*='/api/portfolio/m/']").count()) === 0, "foto tidak tampil sebelum password");
    ok((await pub.locator('meta[name="robots"]').getAttribute("content")).includes("noindex"), "halaman noindex");
    ok((await pub.request.get(`${BASE}/api/portfolio/m/${item}/web`)).status() === 401, "URL foto langsung ditolak tanpa password");
    await pub.fill("[data-testid=album-view-lock] input[name=password]", "salah");
    await pub.click("[data-testid=album-view-lock] button[type=submit]");
    ok(await seen(pub.locator("[data-testid=album-view-lock] [role=alert]")), "password salah ditolak");
    await pub.fill("[data-testid=album-view-lock] input[name=password]", "intern2026");
    await pub.click("[data-testid=album-view-lock] button[type=submit]");
    ok(await seen(pub.locator("[data-testid=album-private-badge]")), "password benar: album terbuka (label privat)");
    ok(await seen(pub.locator(`img[src*="/api/portfolio/m/${item}"]`)), "foto tampil");
    ok((await pub.request.get(`${BASE}/api/portfolio/m/${item}/web`)).status() === 200, "URL foto bisa dibuka setelah password");

    // Ganti password → akses lama gugur
    sql(`update "PortfolioAlbum" set "viewHash"='$2a$10$abcdefghijklmnopqrstuuK0kU2pP0R3b3e0Qe4k2tB9W8gH1yQ6' where id='${albumId}'`);
    ok((await pub.request.get(`${BASE}/api/portfolio/m/${item}/web`)).status() === 401, "password diganti: akses lama gugur");
    ok(errors.length === 0, "tidak ada error JS " + errors.join(" | "));
    console.log("\nSEMUA UJI ALBUM INTERNAL LOLOS");
  } finally {
    if (albumId) sql(`delete from "PortfolioAlbum" where id='${albumId}'`);
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
