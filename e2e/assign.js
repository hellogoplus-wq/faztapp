// Uji notifikasi & terima/tolak sesi oleh fotografer (dengan pengalihan otomatis).
// Server uji harus dijalankan dengan EMAIL_TRANSPORT=log.
//   BASE_URL=http://localhost:3000 node e2e/assign.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const DATE = new Date(Date.now() + (400 + Math.floor(Math.random() * 5000)) * 86400000).toISOString().slice(0, 10);
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }), 15000);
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
  sql(`UPDATE "User" SET "takesSessions" = false`); // hanya A & B uji ini yang aktif
  const slug = `tugas-${RUN}`;
  const pkg = sql(`select p.id from "Package" p join "Service" s on s.id=p."serviceId" where s.slug='personal' limit 1`);
  const role = sql(`select id from "Role" where key='photographer'`);
  const cityId = sql(`insert into "City"(id, slug, name, timezone, "bufferMinutes", "updatedAt") values ('c${RUN}', '${slug}', 'Tugas ${RUN}', 'Asia/Makassar', 60, now()) returning id`).split("\n")[0];
  sql(`insert into "Price"(id, "cityId", "packageId", amount, "updatedAt") values ('pr${RUN}', '${cityId}', '${pkg}', 360000, now())`);
  const hash = bcrypt.hashSync("fotografer88", 10);
  const people = { a: `fa-${RUN}@uji.fazt.photo`, b: `fb-${RUN}@uji.fazt.photo` };
  for (const k of ["a", "b"]) {
    sql(`insert into "User"(id, email, name, "passwordHash", "takesSessions", "termsVersion", "termsAcceptedAt") values ('u${k}${RUN}', '${people[k]}', 'Foto${k.toUpperCase()} ${RUN}', '${hash}', true, coalesce((select value->>'termsVersion' from "AppSetting" where key='partner'), '1.0'), now())`);
    sql(`insert into "UserRole"(id, "userId", "roleId", "cityId") values ('r${k}${RUN}', 'u${k}${RUN}', '${role}', '${cityId}')`);
  }
  const browser = await chromium.launch();
  const errors = [];
  const newPage = async () => {
    const p = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
    return p;
  };
  const login = async (p, email, password) => {
    await p.goto(`${BASE}/admin/login`);
    await p.fill("#email", email);
    await p.fill("#password", password);
    await p.click("button[type=submit]");
    await p.waitForURL((u) => !u.pathname.includes("/login"));
  };
  const book = async (time, email) => {
    const c = await newPage();
    await c.goto(`${BASE}/kota/${slug}/booking?paket=${pkg}&tanggal=${DATE}&jam=${time}`);
    await c.locator(`[data-slot="${time}"][aria-checked=true]`).waitFor();
    await c.fill("#location", "Taman Kota");
    await c.fill("#name", `Klien ${RUN}`);
    await c.fill("#phone", "081234567890");
    await c.fill("#email", email);
    await c.fill("#password", "rahasia88");
    await c.getByRole("button", { name: "Kirim booking" }).click();
    await c.waitForURL(/\/b\/FZ-/);
    return c.url().split("/b/")[1];
  };
  const payDp = async (owner, code) => {
    await owner.goto(`${BASE}/admin/bookings?q=${code}`);
    await owner.locator("tbody a").first().click();
    await owner.getByRole("button", { name: "Catat pembayaran" }).click();
    await toast(owner, "Pembayaran tercatat");
  };
  const who = (code) => sql(`select coalesce("photographerId",'-')||'|'||coalesce("photographerStatus",'-') from "Booking" where code='${code}'`);
  try {
    const owner = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    await login(owner, ADMIN_EMAIL, ADMIN_PASSWORD);

    const code1 = await book("10:00", `t1-${RUN}@uji.fazt.photo`);
    ok(who(code1) === `ua${RUN}|PENDING`, "booking otomatis ditugaskan ke fotografer A (menunggu konfirmasi)");
    ok(sql(`select count(*) from "EmailLog" where "to"='${people.a}'`) === "0", "belum ada email ke fotografer sebelum DP masuk");

    const fa = await newPage();
    await login(fa, people.a, "fotografer88");
    ok(await seen(fa.locator("[data-testid=my-session]", { hasText: "Menunggu DP klien" })), "portal A: sesi tampil sebagai 'Menunggu DP klien'");

    await payDp(owner, code1);
    ok(!!(await waitFor(() => sql(`select subject from "EmailLog" where "to"='${people.a}' and kind='photographerAsk' limit 1`))), "DP masuk → email 'Sesi baru untukmu' ke fotografer A");
    await fa.goto(`${BASE}/fotografer`);
    const card = fa.locator("[data-testid=to-confirm]");
    ok(await seen(card.getByRole("button", { name: "Terima sesi" })), "portal A: muncul 'Perlu konfirmasi' + tombol Terima / Tolak");
    await card.getByRole("button", { name: "Tolak" }).click();
    await card.getByLabel("Alasan menolak").fill("Ada acara keluarga");
    fa.once("dialog", (d) => d.accept());
    await card.getByRole("button", { name: "Tolak sesi" }).click();
    ok(await toast(fa, "dialihkan ke fotografer lain"), "A menolak → sesi otomatis dialihkan");
    ok(who(code1) === `ub${RUN}|PENDING`, "sesi sekarang ditugaskan ke fotografer B");
    ok(!!(await waitFor(() => sql(`select id from "EmailLog" where "to"='${people.b}' and kind='photographerAsk' limit 1`))), "email permintaan konfirmasi ke fotografer B");

    const fb = await newPage();
    await login(fb, people.b, "fotografer88");
    await fb.goto(`${BASE}/fotografer`);
    await fb.locator("[data-testid=to-confirm]").getByRole("button", { name: "Terima sesi" }).click();
    ok(await toast(fb, "Sesi diterima"), "B menerima sesi");
    ok(who(code1) === `ub${RUN}|ACCEPTED`, "status penugasan: diterima");
    await owner.goto(`${BASE}/admin/bookings?q=${code1}`);
    await owner.locator("tbody a").first().click();
    const panel = owner.locator("[data-testid=photographer-panel]");
    ok(await seen(panel.getByText("sudah menerima")), "admin: fotografer B sudah menerima");
    ok(await seen(panel.locator("[data-testid=declines]", { hasText: "Ada acara keluarga" })), "admin: riwayat penolakan A + alasannya");

    // Semua menolak → "Butuh fotografer".
    const code2 = await book("15:00", `t2-${RUN}@uji.fazt.photo`);
    const first = who(code2).split("|")[0];
    await payDp(owner, code2);
    const pages = { [`ua${RUN}`]: fa, [`ub${RUN}`]: fb };
    for (const id of [first, first === `ua${RUN}` ? `ub${RUN}` : `ua${RUN}`]) {
      const p = pages[id];
      await p.goto(`${BASE}/fotografer`);
      const c = p.locator("[data-testid=to-confirm]");
      await c.getByRole("button", { name: "Tolak" }).first().click();
      p.once("dialog", (d) => d.accept());
      await c.getByRole("button", { name: "Tolak sesi" }).click();
      await toast(p, "Sesi ditolak");
    }
    ok(who(code2) === "-|-", "A dan B menolak → sesi tanpa fotografer");
    await owner.goto(`${BASE}/admin/bookings?q=${code2}`);
    await owner.locator("tbody a").first().click();
    const decl = owner.locator("[data-testid=declines]");
    ok(await seen(decl.getByText(`FotoA ${RUN}`)) && await seen(decl.getByText(`FotoB ${RUN}`)), "admin: kedua penolakan tercatat, sesi perlu ditugaskan manual");
  } finally {
    sql(`delete from "Booking" where "cityId"='c${RUN}'`);
    sql(`delete from "City" where id='c${RUN}'`);
    sql(`delete from "User" where id in ('ua${RUN}','ub${RUN}')`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI PENUGASAN FOTOGRAFER LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
