// Uji tombol WhatsApp admin → fotografer (intro + panduan, detail klien) dan PDF panduan khusus login.
//   BASE_URL=http://localhost:3000 node e2e/photographer-wa.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (c, m) => { if (!c) throw new Error("GAGAL: " + m); console.log("✓", m); };

(async () => {
  const city = sql(`select id from "City" where slug='manado'`);
  const uid = `pwa${RUN}`, pEmail = `pwa-${RUN}@uji.fazt.photo`;
  const role = sql(`select id from "Role" where name='Fotografer' limit 1`);
  const tv = sql(`select coalesce((select value->>'termsVersion' from "AppSetting" where key='partner'), '1.0')`);
  sql(`insert into "User"(id,email,name,phone,"passwordHash","termsVersion","termsAcceptedAt","takesSessions") values ('${uid}','${pEmail}','Wa Uji ${RUN}','0812-7777-${RUN.slice(0, 4).replace(/\D/g, "1").padEnd(4, "1")}','${bcrypt.hashSync("fotografer88", 10)}','${tv}',now(),true)`);
  sql(`insert into "UserRole"(id,"userId","roleId","cityId") values ('ur${RUN}','${uid}','${role}','${city}')`);
  const [bid, prev] = sql(`select b.id||'|'||coalesce(b."photographerId",'') from "Booking" b where b.status='CONFIRMED' and b."startAt">now() and b."cityId"='${city}' order by b."startAt" limit 1`).split("|");
  ok(!!bid, "ada booking CONFIRMED mendatang");
  sql(`update "Booking" set "photographerId"='${uid}' where id='${bid}'`);
  const code = sql(`select code from "Booking" where id='${bid}'`);
  const client = sql(`select c.name from "Client" c join "Booking" b on b."clientId"=c.id where b.id='${bid}'`);
  const browser = await chromium.launch();
  try {
    // PDF panduan: tanpa login → ke halaman login
    const r = await fetch(`${BASE}/fotografer/panduan`, { redirect: "manual" });
    ok([302, 303, 307, 308].includes(r.status) && /admin\/login/.test(r.headers.get("location") || ""), "panduan PDF tanpa login dialihkan ke login");

    const a = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
    await a.goto(`${BASE}/admin/login`);
    await a.fill("#email", ADMIN_EMAIL);
    await a.fill("#password", ADMIN_PASSWORD);
    await a.click("button[type=submit]");
    await a.waitForURL(`${BASE}/admin`);

    await a.goto(`${BASE}/admin/fotografer`);
    const card = a.locator("[data-testid=photographer-card]", { hasText: `Wa Uji ${RUN}` });
    ok(await seen(card), "kartu fotografer tampil");
    const intro = decodeURIComponent(await card.locator("[data-testid=wa-intro]").getAttribute("href"));
    ok(intro.includes("phone=62812") && intro.includes("selamat bergabung") && intro.includes("/fotografer/panduan"), "tombol Intro Fazt & panduan foto: nomor 62 + link panduan");
    await card.locator("summary", { hasText: "Kirim detail klien" }).click();
    const brief1 = decodeURIComponent(await card.locator("[data-testid=wa-brief]").first().getAttribute("href"));
    ok(brief1.includes(client) && brief1.includes(`/fotografer/sesi/${bid}`), "daftar sesi mendatang: tombol kirim detail klien");

    await a.goto(`${BASE}/admin/bookings/${bid}`);
    const brief = decodeURIComponent(await a.locator("[data-testid=photographer-panel] [data-testid=wa-brief]").getAttribute("href"));
    ok(brief.includes(client) && brief.includes(code) && brief.includes("Jadwal:") && brief.includes("Lokasi:") && !brief.includes("Rp"), "detail booking: kirim detail klien (tanpa nominal pembayaran)");
    ok(await seen(a.locator("[data-testid=photographer-panel] [data-testid=wa-intro]")), "detail booking: tombol intro & panduan");

    // Fotografer login → PDF terbuka
    const f = await (await browser.newContext()).newPage();
    await f.goto(`${BASE}/admin/login`);
    await f.fill("#email", pEmail);
    await f.fill("#password", "fotografer88");
    await f.click("button[type=submit]");
    await f.waitForURL(/\/fotografer/);
    ok(await seen(f.locator("[data-testid=guide-link]")), "portal fotografer: tombol Panduan");
    const res = await f.request.get(`${BASE}/fotografer/panduan`);
    ok(res.status() === 200 && res.headers()["content-type"] === "application/pdf" && (await res.body()).subarray(0, 4).toString() === "%PDF", "fotografer login: PDF panduan terbuka");
    console.log("\nSEMUA UJI WA FOTOGRAFER LOLOS");
  } finally {
    sql(`update "Booking" set "photographerId"=${prev ? `'${prev}'` : "null"} where id='${bid}'`);
    sql(`delete from "UserRole" where "userId"='${uid}'`);
    sql(`delete from "AuditLog" where "userId"='${uid}'`);
    sql(`delete from "User" where id='${uid}'`);
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
