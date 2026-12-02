// Uji kota luar negeri (overseas): harga USD, dibayar Rupiah sesuai kurs, ketentuan tambahan, 7 hari kerja.
//   BASE_URL=http://localhost:3000 node e2e/overseas.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const OFF = 400 + Math.floor(Math.random() * 5000);
const day = (n) => new Date(Date.now() + (n + OFF) * 86400000).toISOString().slice(0, 10);
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};

(async () => {
  ok(sql(`select count(*) from "City" where currency='USD'`) === "18", "18 kota overseas dari pricelist sudah ada");
  const tier = sql(`select string_agg(c.slug||':'||p."foreignAmount", ',' order by c.slug, p."foreignAmount") from "Price" p join "City" c on c.id=p."cityId" where c.slug in ('seoul','bangkok','paris','niseko')`);
  ok(tier === "bangkok:250,bangkok:400,niseko:500,niseko:700,paris:300,paris:480,seoul:280,seoul:450", "harga sesuai pricelist (250/400, 280/450, 300/480, 500/700 USD)");
  const rate = Number(sql(`select coalesce((select (value->>'USD')::int from "AppSetting" where key='fx'), 16500)`));
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp = { width: 430, height: 932 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  const c = await ctx();
  await c.goto(`${BASE}/`);
  ok(await seen(c.locator("[data-testid=overseas-link]", { hasText: "18 kota" })), "beranda: link ✈ Overseas · 18 kota");
  await c.goto(`${BASE}/kota`);
  const ovs = c.locator("#overseas");
  ok(await seen(ovs.getByText("mulai 280 USD")) && await seen(ovs.getByText("Fotografer Niseko")), "/kota: bagian Luar negeri per negara dengan harga USD");
  ok(!(await c.locator("[data-testid=map-city][href='/kota/singapore']").count()), "peta Indonesia tidak menampilkan kota luar negeri");

  await c.goto(`${BASE}/kota/seoul`);
  ok((await c.title()).startsWith("Fotografer Seoul Mulai 280 USD"), "judul SEO Seoul dengan harga USD");
  ok(await seen(c.locator("[data-testid=city-from]", { hasText: "280 USD" })), "hero: mulai 280 USD");
  ok(await seen(c.getByText("Foto dikirim ≤ 7 hari kerja")), "janji pengiriman 7 hari kerja (bukan 24 jam)");
  const card = c.locator("[data-testid=package]", { hasText: "1 jam" }).first();
  ok((await card.innerText()).includes("280 USD") && (await card.innerText()).includes(`≈ Rp${(280 * rate).toLocaleString("id-ID")}`), "kartu paket: 280 USD ≈ Rupiah");
  ok(await seen(c.locator("[data-testid=service-note]", { hasText: "termasuk untuk fotografer" })), "ketentuan biaya tambahan ditanggung klien");
  await card.getByRole("link").click();
  await c.waitForURL(/\/booking/);
  ok(await seen(c.locator("[data-testid=fx-note]", { hasText: `Rp${rate.toLocaleString("id-ID")}/USD` })), "form booking: dibayar Rupiah sesuai kurs");
  await c.fill("#date", day(3));
  await c.locator(`[data-slot="10:00"]`).click();
  await c.fill("#location", "Gyeongbokgung Palace");
  await c.fill("#name", `Ovs ${RUN}`);
  await c.fill("#phone", "081234567890");
  await c.fill("#email", `ovs-${RUN}@uji.fazt.photo`);
  await c.fill("#password", "rahasia88");
  await c.getByRole("button", { name: "Kirim booking" }).click();
  await c.waitForURL(/\/b\/FZ-/);
  const code = c.url().split("/b/")[1];
  ok(sql(`select total from "Booking" where code='${code}'`) === String(280 * rate), `booking Seoul ditagih Rp${(280 * rate).toLocaleString("id-ID")} (280 USD × kurs)`);
  ok(sql(`select to_char("startAt" at time zone 'UTC' at time zone 'Asia/Seoul', 'HH24:MI') from "Booking" where code='${code}'`) === "10:00", "jam sesi mengikuti zona waktu Seoul");

  const owner = await ctx({ width: 1360, height: 900 });
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);
  await owner.goto(`${BASE}/admin/harga?kota=seoul`);
  ok(await seen(owner.getByRole("columnheader", { name: "Harga (USD)" })), "admin harga: kota overseas diisi dalam USD");
  const fx = owner.locator("[data-testid=fx-panel]");
  await fx.locator("input[name=rate]").fill("17000");
  await fx.getByRole("button", { name: /Simpan kurs/ }).click();
  ok(await seen(owner.locator("[data-sonner-toast]", { hasText: "dihitung ulang" })), "ubah kurs → harga Rupiah dihitung ulang");
  ok(sql(`select amount from "Price" p join "City" c on c.id=p."cityId" where c.slug='seoul' and p."foreignAmount"=280`) === "4760000", "280 USD × 17.000 = Rp4.760.000");
  ok(sql(`select total from "Booking" where code='${code}'`) === String(280 * rate), "booking lama tidak berubah");
  await fx.locator("input[name=rate]").fill(String(rate));
  await fx.getByRole("button", { name: /Simpan kurs/ }).click();
  await seen(owner.locator("[data-sonner-toast]", { hasText: `Rp${rate.toLocaleString("id-ID")}` }));
  sql(`delete from "Booking" where code='${code}'`);
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI OVERSEAS LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
