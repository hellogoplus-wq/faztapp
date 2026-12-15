// Uji tagihan pelunasan otomatis H-7: cron → email klien, follow-up oleh admin di dashboard, fotografer tidak dilibatkan.
//   BASE_URL=http://localhost:3000 node e2e/balance.js   (server dengan SESSION_SECRET yang sama dengan .env)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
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
const secret = process.env.SESSION_SECRET || (fs.readFileSync(".env", "utf8").match(/^SESSION_SECRET="?([^"\n]+)"?/m) || [])[1];
const KEY = process.env.CRON_SECRET || crypto.createHmac("sha256", secret).update("fazt-cron").digest("hex");
const cron = (key = KEY) => fetch(`${BASE}/api/cron/balance`, { method: "POST", headers: { "x-cron-key": key } });

(async () => {
  const city = sql(`select id from "City" where slug='manado'`);
  const uid = `bal${RUN}`;
  const pEmail = `bal-${RUN}@uji.fazt.photo`;
  const role = sql(`select id from "Role" where name='Fotografer' limit 1`);
  const tv = sql(`select coalesce((select value->>'termsVersion' from "AppSetting" where key='partner'), '1.0')`);
  sql(`insert into "User"(id,email,name,"passwordHash","termsVersion","termsAcceptedAt") values ('${uid}','${pEmail}','Bal Uji ${RUN}','${bcrypt.hashSync("fotografer88", 10)}','${tv}',now())`);
  sql(`insert into "UserRole"(id,"userId","roleId","cityId") values ('ur${RUN}','${uid}','${role}','${city}')`);
  // Pinjam booking uji yang sudah batal, jadikan sesi H-3 yang baru DP.
  const [bid, prev] = sql(`select b.id||'|'||row_to_json(b)::text from "Booking" b join "Client" c on c.id=b."clientId" where c.email like '%@uji.fazt.photo' and c.email is not null and b.status='CANCELLED' and b."cityId"='${city}' and b."depositAmount" < b.total order by b."createdAt" desc limit 1`).split(/\|(.*)/s);
  ok(!!bid, "ada booking uji untuk dipinjam");
  const orig = JSON.parse(prev);
  const restore = () =>
    sql(`update "Booking" set status='CANCELLED', "startAt"='${orig.startAt}', "endAt"='${orig.endAt}', "paidAmount"=${orig.paidAmount}, "photographerId"=${orig.photographerId ? `'${orig.photographerId}'` : "null"}, "photographerStatus"=${orig.photographerStatus ? `'${orig.photographerStatus}'` : "null"}, "balanceReminderAt"=null, "balanceDueReminderAt"=null where id='${bid}'`);
  const start = new Date(Date.now() + 3 * 86400000 + 4000 * 1000 + Math.floor(Math.random() * 1e6));
  sql(`update "Booking" set status='CONFIRMED', "startAt"='${start.toISOString()}', "endAt"='${new Date(start.getTime() + 3600e3).toISOString()}', "paidAmount"="depositAmount", "photographerId"='${uid}', "photographerStatus"='ACCEPTED', "balanceReminderAt"=null, "balanceDueReminderAt"=null where id='${bid}'`);
  const code = sql(`select code from "Booking" where id='${bid}'`);
  const clientEmail = sql(`select c.email from "Client" c join "Booking" b on b."clientId"=c.id where b.id='${bid}'`);
  const due = Number(sql(`select total-"paidAmount" from "Booking" where id='${bid}'`));
  const since = sql(`select now()`);
  const browser = await chromium.launch();
  const errors = [];
  try {
    ok((await cron("salah")).status === 403, "endpoint cron menolak kunci salah");
    const r1 = await (await cron()).json();
    ok(r1.sent >= 1, `cron mengirim tagihan (${r1.sent} booking)`);
    ok(!!sql(`select "balanceReminderAt" from "Booking" where id='${bid}'`), "booking ditandai sudah ditagih");
    ok(!!sql(`select id from "EmailLog" where "to"='${clientEmail}' and kind='balanceRequest' and "createdAt">='${since}' limit 1`), "email tagihan ke klien");
    ok(sql(`select count(*) from "EmailLog" where "to"='${pEmail}'`) === "0", "fotografer tidak dikirimi email tagihan");
    const r2 = await (await cron()).json();
    ok(sql(`select count(*) from "EmailLog" where "to"='${clientEmail}' and kind='balanceRequest' and "createdAt">='${since}'`) === "1" && r2.sent === 0, "cron kedua tidak mengirim dobel");
    ok(r2.dueSent === 0 || !sql(`select "balanceDueReminderAt" from "Booking" where id='${bid}'`), "ditagih setelah tenggat: tanpa pengingat kedua");

    // Pengingat di jam tenggat: tagihan pertama terkirim 3 hari lalu, tenggat baru saja lewat.
    const start2 = new Date(Date.now() + 7 * 86400000 - 60 * 1000);
    sql(`update "Booking" set "startAt"='${start2.toISOString()}', "endAt"='${new Date(start2.getTime() + 3600e3).toISOString()}', "balanceReminderAt"=now() - interval '3 days', "balanceDueReminderAt"=null where id='${bid}'`);
    const r3 = await (await cron()).json();
    ok(r3.dueSent >= 1 && !!sql(`select "balanceDueReminderAt" from "Booking" where id='${bid}'`), "cron: pengingat di jam tenggat terkirim");
    const dm = sql(`select subject from "EmailLog" where "to"='${clientEmail}' and kind='balanceDue' and "createdAt">='${since}' order by "createdAt" desc limit 1`);
    ok(/batas pelunasan|payment deadline|마감|截止/.test(dm), "email pengingat hari tenggat ke klien: " + dm);
    await cron();
    ok(sql(`select count(*) from "EmailLog" where "to"='${clientEmail}' and kind='balanceDue' and "createdAt">='${since}'`) === "1", "pengingat tenggat tidak dobel");
    sql(`update "Booking" set "startAt"='${start.toISOString()}', "endAt"='${new Date(start.getTime() + 3600e3).toISOString()}' where id='${bid}'`);

    // Portal fotografer
    const f = await (await browser.newContext({ viewport: { width: 430, height: 932 } })).newPage();
    f.on("pageerror", (e) => errors.push(e.message));
    await f.goto(`${BASE}/admin/login`);
    await f.fill("#email", pEmail);
    await f.fill("#password", "fotografer88");
    await f.click("button[type=submit]");
    await f.waitForURL(/\/fotografer/);
    await f.goto(`${BASE}/fotografer`);
    await f.locator("h1").first().waitFor();
    ok((await f.locator("[data-testid=balance-followups]").count()) === 0, "portal fotografer: tidak ada daftar follow-up pelunasan");
    await f.goto(`${BASE}/fotografer/sesi/${bid}`);
    await f.locator("h1").first().waitFor();
    ok((await f.locator("[data-testid=session-balance]").count()) === 0, "halaman sesi fotografer: tanpa banner tagihan");

    // Klien & admin
    const c = await (await browser.newContext()).newPage();
    c.on("pageerror", (e) => errors.push(e.message));
    await c.goto(`${BASE}/b/${code}`);
    ok(await seen(c.locator("[data-testid=balance-deadline]", { hasText: "Pelunasan" })), "halaman klien: tenggat pelunasan tampil");
    const a = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
    await a.goto(`${BASE}/admin/login`);
    await a.fill("#email", ADMIN_EMAIL);
    await a.fill("#password", ADMIN_PASSWORD);
    await a.click("button[type=submit]");
    await a.waitForURL(`${BASE}/admin`);
    const item = a.locator("[data-testid=balance-followup]", { hasText: due.toLocaleString("id-ID") });
    ok(await seen(item), "dashboard admin: daftar Follow-up pelunasan + nominal sisa");
    const wa = decodeURIComponent(await item.locator("[data-testid=balance-followup-wa]").getAttribute("href"));
    ok(wa.includes("Mengingatkan sesi foto") && wa.includes(`Fotografer: Bal, akan follow-up setelah pelunasan diterima.`) && wa.includes("Terima kasih 🙏") && wa.includes(`/b/${code}?bayar=1#bayar`), "tombol WA follow-up admin berisi link bayar");
    ok(wa.startsWith("https://api.whatsapp.com/send?phone=") && wa.includes("🙏"), "link WA pakai api.whatsapp.com, emoji utuh");
    await a.goto(`${BASE}/admin/bookings/${bid}`);
    const bw = decodeURIComponent(await a.locator("[data-testid=balance-wa]").getAttribute("href"));
    ok(bw.includes("Mengingatkan sesi foto") && !bw.includes("galeri langsung kami kirim"), "detail booking: WA pelunasan sebelum sesi pakai teks H-7");
    ok(await seen(a.locator("[data-testid=balance-auto]", { hasText: "terkirim" })), "admin: status tagihan otomatis terkirim");
    await a.goto(`${BASE}/admin/pembayaran`);
    ok(await seen(a.locator("input[name=balanceDays]")), "admin: pengaturan H-berapa pelunasan");

    // Lunas → hilang dari follow-up
    sql(`update "Booking" set "paidAmount"=total where id='${bid}'`);
    await a.goto(`${BASE}/admin`);
    await a.locator("[data-testid=kpis]").waitFor();
    ok(!(await seen(a.locator(`[data-testid=balance-followup] a[href*="${bid}"]`), 1500)), "setelah lunas, hilang dari daftar follow-up admin");
    ok(errors.length === 0, "tidak ada error JS " + errors.join(" | "));
    console.log("\nSEMUA UJI PELUNASAN H-7 LOLOS");
  } finally {
    restore();
    sql(`delete from "UserRole" where "userId"='${uid}'`);
    sql(`delete from "AuditLog" where "userId"='${uid}'`);
    sql(`delete from "User" where id='${uid}'`);
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
