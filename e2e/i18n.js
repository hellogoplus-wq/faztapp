// Uji multi-bahasa: URL per bahasa, hreflang, ganti bahasa, booking dalam bahasa Inggris, halaman booking & bayar.
//   BASE_URL=http://localhost:3000 node e2e/i18n.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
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

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp = { width: 430, height: 932 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 120)}`));
    return p;
  };
  const p = await ctx();
  const checks = [
    ["/", "id-ID", "Foto Sekarang, Besok Jadi!", "Booking di kota kamu"],
    ["/en", "en", "Shoot Today, Photos Tomorrow!", "Book in your city"],
    ["/ko", "ko-KR", "오늘 촬영, 내일 완성!", "도시를 선택해 예약"],
    ["/zh", "zh-CN", "今天拍摄，明天出片！", "选择你的城市预订"],
  ];
  for (const [path, lang, title, text] of checks) {
    await p.goto(`${BASE}${path}`);
    ok((await p.getAttribute("html", "lang")) === lang && (await p.title()).includes(title) && (await seen(p.getByText(text))), `${path}: bahasa ${lang}, judul & isi diterjemahkan`);
  }
  await p.goto(`${BASE}/ko/kota/seoul`);
  ok((await p.title()).startsWith("서울 스냅 촬영 280 USD부터"), "SEO Korea: '서울 스냅 촬영 280 USD부터'");
  ok((await p.locator('meta[name="keywords"]').getAttribute("content")).includes("서울 스냅"), "kata kunci Korea (서울 스냅)");
  const hre = await p.locator('link[rel="alternate"][hreflang]').evaluateAll((els) => els.map((e) => `${e.getAttribute("hreflang")}=${new URL(e.href).pathname}`));
  ok(["id-ID=/kota/seoul", "en=/en/kota/seoul", "ko-KR=/ko/kota/seoul", "zh-CN=/zh/kota/seoul", "x-default=/kota/seoul"].every((h) => hre.includes(h)), "hreflang lengkap 4 bahasa + x-default");
  ok(new URL(await p.locator('link[rel="canonical"]').getAttribute("href")).pathname === "/ko/kota/seoul", "canonical versi Korea");
  await p.goto(`${BASE}/zh/kota/tokyo`);
  ok((await p.getByRole("heading", { level: 1 }).innerText()).includes("东京"), "nama kota dalam bahasa Mandarin (东京)");
  const sm = await (await p.request.get(`${BASE}/sitemap.xml`)).text();
  ok(sm.includes("/en/kota/seoul") && sm.includes('hreflang="ko-KR"'), "sitemap: URL per bahasa + hreflang");

  // Ganti bahasa dari header → URL sama, bahasa lain.
  await p.goto(`${BASE}/kota/manado`);
  await p.locator("[data-testid=lang-switcher] button").first().click();
  await p.getByRole("option", { name: "English" }).click();
  await p.waitForURL(/\/en\/kota\/manado$/);
  ok((await p.getByRole("heading", { level: 1 }).innerText()) === "Photographer in Manado", "ganti bahasa ke English di halaman yang sama");

  // Booking dalam bahasa Inggris.
  await p.locator("[data-testid=package]", { hasText: "1 hour" }).first().getByRole("link").click();
  await p.waitForURL(/\/en\/kota\/manado\/booking/);
  ok(await seen(p.getByRole("button", { name: "Send booking" })), "form booking berbahasa Inggris");
  await p.fill("#date", day(2));
  await p.locator(`[data-slot="11:00"]`).click();
  await p.fill("#location", "Hotel lobby");
  await p.fill("#name", `Guest ${RUN}`);
  await p.fill("#phone", "+6281234567890");
  await p.fill("#email", `guest-${RUN}@uji.fazt.photo`);
  await p.fill("#password", "secret888");
  await p.getByRole("button", { name: "Send booking" }).click();
  await p.waitForURL(/\/en\/b\/FZ-/);
  ok(true, "setelah booking tetap di versi Inggris (/en/b/…)");
  ok(await seen(p.getByText("Awaiting deposit")) && await seen(p.getByText(/Next step: pay the Rp[\d.]+ deposit/)), "halaman booking berbahasa Inggris (status & langkah bayar)");
  ok(await seen(p.getByRole("link", { name: "Download invoice (PDF)" })), "tombol invoice berbahasa Inggris");
  const code = p.url().split("/b/")[1];
  sql(`delete from "Booking" where code='${code}'`);

  // Admin tetap Bahasa Indonesia.
  await p.goto(`${BASE}/en/admin/login`);
  ok(new URL(p.url()).pathname === "/admin/login", "/en/admin dialihkan ke panel admin (Bahasa Indonesia)");
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI MULTI-BAHASA LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
