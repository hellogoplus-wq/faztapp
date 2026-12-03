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

  // ── Tahap 2: panel klien, email, akun, legal, konten database ──
  ok(await seen(p.getByText("Upload deposit proof")) || await seen(p.getByRole("button", { name: "Send payment proof" })), "form bukti bayar berbahasa Inggris");
  ok(await seen(p.getByRole("button", { name: "Cancel booking" })), "tombol batal berbahasa Inggris");
  ok(sql(`select locale from "Booking" where code='${code}'`) === "en", "bahasa booking tersimpan (en)");
  ok(sql(`select locale from "Client" where email='guest-${RUN}@uji.fazt.photo'`) === "en", "bahasa klien tersimpan (en)");
  let subj = "";
  for (let i = 0; i < 20 && !subj; i++) {
    subj = sql(`select subject from "EmailLog" where "to"='guest-${RUN}@uji.fazt.photo' order by "createdAt" desc limit 1`);
    if (!subj) await p.waitForTimeout(500);
  }
  ok(/^Booking FZ-\S+ received · pay the Rp[\d.]+ deposit$/.test(subj), `email booking dalam bahasa Inggris (${subj})`);
  await p.goto(`${BASE}/en/akun`);
  ok(await seen(p.getByRole("tab", { name: /Sessions/ })) && await seen(p.getByRole("button", { name: "Sign out" })), "halaman akun berbahasa Inggris");
  ok(await seen(p.locator(`a[href="/en/b/${code}"]`)), "link sesi di akun tetap /en/");
  await p.goto(`${BASE}/ko/akun?tab=profil`);
  ok(await seen(p.getByRole("button", { name: "프로필 저장" })), "akun berbahasa Korea (tab profil)");
  sql(`delete from "Booking" where code='${code}'`);

  await p.goto(`${BASE}/en/syarat`);
  ok((await p.getByRole("heading", { level: 1 }).innerText()) === "Terms of Service" && await seen(p.locator("[data-testid=legal-prevails]")), "Syarat Layanan bahasa Inggris + catatan versi Indonesia berlaku");
  ok(await seen(p.getByText("Deposits are non-refundable", { exact: false })), "isi syarat diterjemahkan");
  await p.goto(`${BASE}/zh/privasi`);
  ok((await p.getByRole("heading", { level: 1 }).innerText()) === "隐私政策", "judul Kebijakan Privasi Mandarin");
  await p.goto(`${BASE}/syarat`);
  ok((await p.getByRole("heading", { level: 1 }).innerText()) === "Syarat Layanan" && !(await p.locator("[data-testid=legal-prevails]").count()), "versi Indonesia tetap asli");

  const faqId = sql(`insert into "Faq"(id, question, answer, sort, active, i18n, "createdAt") values ('faq-uji-${RUN}', 'Pertanyaan uji ${RUN}?', 'Jawaban uji', 999, true, '{"en":{"question":"Test question ${RUN}?","answer":"Test answer"}}', now()) returning id`);
  await p.goto(`${BASE}/en/faq`);
  ok(await seen(p.getByText(`Test question ${RUN}?`)), "FAQ dari database tampil terjemahan Inggris");
  await p.goto(`${BASE}/faq`);
  ok(await seen(p.getByText(`Pertanyaan uji ${RUN}?`)), "FAQ Indonesia tetap asli");
  sql(`delete from "Faq" where id='${faqId}'`);

  const robots = await (await p.request.get(`${BASE}/robots.txt`)).text();
  ok(robots.includes("Allow: /api/kota/") && robots.includes("Disallow: /en/akun"), "robots: gambar kota boleh, akun /en ditutup");
  const av = await p.request.get(`${BASE}/api/staff/avatar/x`);
  ok(av.status() === 401 && (av.headers()["x-robots-tag"] ?? "").includes("noindex"), "endpoint pribadi 401 + X-Robots-Tag noindex");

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
