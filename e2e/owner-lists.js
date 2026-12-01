// Uji halaman Fotografer & Klien (khusus Owner) + hapus akun klien.
//   BASE_URL=http://localhost:3000 node e2e/owner-lists.js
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
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};

(async () => {
  const city = sql(`select id from "City" where slug='manado'`);
  const pkg = sql(`select p.id from "Package" p join "Service" s on s.id=p."serviceId" where s.slug='personal' limit 1`);
  const role = sql(`select id from "Role" where key='photographer'`);
  const hash = bcrypt.hashSync("rahasia88", 10);
  // Fotografer uji + 2 klien: satu tanpa bayar, satu sudah bayar DP.
  sql(`insert into "User"(id, email, name, "passwordHash", "takesSessions", gear) values ('ol${RUN}', 'ol-${RUN}@uji.fazt.photo', 'Lensa ${RUN}', '${hash}', false, 'Sony A7IV + 35mm')`);
  sql(`insert into "UserRole"(id, "userId", "roleId", "cityId") values ('olr${RUN}', 'ol${RUN}', '${role}', '${city}')`);
  for (const [k, paid] of [["a", 0], ["b", 150000]]) {
    sql(`insert into "Client"(id, name, phone, email, "passwordHash") values ('oc${k}${RUN}', 'Hapus${k.toUpperCase()} ${RUN}', '0812${RUN}', 'oc${k}-${RUN}@uji.fazt.photo', '${hash}')`);
    sql(`insert into "Booking"(id, code, "cityId", "clientId", "packageId", "startAt", "endAt", location, status, subtotal, total, "depositAmount", "paidAmount", "updatedAt")
         values ('ob${k}${RUN}', 'FZ-OL${k.toUpperCase()}${RUN.toUpperCase()}', '${city}', 'oc${k}${RUN}', '${pkg}', now() + interval '900 days', now() + interval '900 days 1 hour', 'Uji', '${paid ? "CONFIRMED" : "PENDING_DP"}', 360000, 360000, 150000, ${paid}, now())`);
  }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async () => {
    const p = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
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
  try {
    const owner = await ctx();
    await login(owner, ADMIN_EMAIL, ADMIN_PASSWORD);
    ok(await seen(owner.getByRole("link", { name: "Fotografer", exact: true })) && await seen(owner.getByRole("link", { name: "Klien", exact: true })), "menu Fotografer & Klien tampil untuk owner");

    await owner.goto(`${BASE}/admin/fotografer`);
    const card = owner.locator("[data-testid=photographer-card]", { hasText: `Lensa ${RUN}` });
    ok(await seen(card), "daftar fotografer menampilkan fotografer");
    ok(await seen(card.getByText("Manado")), "kartu fotografer: area kota");
    await card.getByText("Profil, gear & gaya").click();
    ok(await seen(card.getByText("Sony A7IV")), "kartu fotografer: gear");

    await owner.goto(`${BASE}/admin/klien?q=${RUN}`);
    const rows = owner.locator("[data-testid=client-row]");
    ok((await rows.count()) === 2, "daftar klien + pencarian");

    // Klien tanpa pembayaran → terhapus total.
    owner.once("dialog", (d) => d.accept());
    await rows.filter({ hasText: `HapusA ${RUN}` }).getByRole("button", { name: "Hapus" }).click();
    ok(await seen(owner.locator("[data-sonner-toast]", { hasText: "beserta 1 booking" })), "hapus klien tanpa pembayaran");
    ok(sql(`select count(*) from "Client" where id='oca${RUN}'`) === "0" && sql(`select count(*) from "Booking" where id='oba${RUN}'`) === "0", "akun & booking belum dibayar ikut terhapus");

    // Klien sudah bayar → data pribadi dihapus, booking tetap (catatan keuangan).
    owner.once("dialog", (d) => d.accept());
    await owner.reload();
    await owner.locator("[data-testid=client-row]", { hasText: `HapusB ${RUN}` }).getByRole("button", { name: "Hapus" }).click();
    ok(await seen(owner.locator("[data-sonner-toast]", { hasText: "tetap disimpan" })), "hapus klien yang sudah bayar");
    ok(sql(`select name||'|'||coalesce(email,'-')||'|'||coalesce("passwordHash",'-') from "Client" where id='ocb${RUN}'`) === "Klien dihapus|-|-", "nama, email & login klien dihapus");
    ok(sql(`select "paidAmount" from "Booking" where id='obb${RUN}'`) === "150000", "booking berbayar tetap ada untuk keuangan");
    const c = await ctx();
    await c.goto(`${BASE}/masuk`);
    await c.fill("#email", `ocb-${RUN}@uji.fazt.photo`);
    await c.fill("#password", "rahasia88");
    await c.getByRole("button", { name: "Masuk" }).click();
    ok(await seen(c.locator("[data-sonner-toast]")) && !c.url().includes("/akun"), "klien yang dihapus tidak bisa login lagi");

    // Bukan owner → tidak bisa akses.
    const ph = await ctx();
    await login(ph, `ol-${RUN}@uji.fazt.photo`, "rahasia88");
    for (const path of ["/admin/klien", "/admin/fotografer"]) {
      await ph.goto(`${BASE}${path}`);
      ok(!(await seen(ph.locator("[data-testid=client-list], [data-testid=photographer-list]"), 3000)), `${path} tertutup untuk non-owner`);
    }
  } finally {
    sql(`delete from "Booking" where id in ('oba${RUN}','obb${RUN}')`);
    sql(`delete from "Client" where id in ('oca${RUN}','ocb${RUN}')`);
    sql(`delete from "User" where id='ol${RUN}'`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI DAFTAR FOTOGRAFER & KLIEN LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
