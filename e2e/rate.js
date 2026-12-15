// Uji rate fotografer per paket per cabang: rate cabang, rate khusus fotografer, dipakai di pendapatan/keuangan.
//   BASE_URL=http://localhost:3000 node e2e/rate.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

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
  const [p1, p2] = sql(`select p."packageId" from "Price" p join "Package" k on k.id=p."packageId" join "Service" s on s.id=k."serviceId" where p."cityId"='${city}' and p.active and k.active and s.active order by p.amount limit 2`).split("\n");
  ok(p1 && p2 && p1 !== p2, "ada 2 paket berharga di Manado");
  // Fotografer uji + 2 sesi terbit yang belum dicairkan.
  const uid = `rateuji${RUN}`;
  const role = sql(`select id from "Role" where name='Fotografer' limit 1`);
  sql(`insert into "User"(id,email,name,"passwordHash") values ('${uid}','rate-${RUN}@uji.fazt.photo','Rate Uji ${RUN}','x')`);
  sql(`insert into "UserRole"(id,"userId","roleId","cityId") values ('ur${RUN}','${uid}','${role}','${city}')`);
  const picks = sql(`select id||'|'||coalesce("photographerId",'')||'|'||"packageId" from "Booking" b where "cityId"='${city}' and status in ('PUBLISHED','COMPLETED') and not exists (select 1 from "PayoutItem" pi where pi."bookingId"=b.id) order by "createdAt" desc limit 2`).split("\n").filter(Boolean).map((l) => l.split("|"));
  ok(picks.length === 2, "ada 2 sesi terbit belum dicairkan untuk diuji");
  sql(`update "Booking" set "photographerId"='${uid}', "packageId"='${p1}' where id='${picks[0][0]}'`);
  sql(`update "Booking" set "photographerId"='${uid}', "packageId"='${p2}' where id='${picks[1][0]}'`);
  const addon = (id) => Number(sql(`select coalesce(sum(amount),0) from "BookingItem" where "bookingId"='${id}' and kind<>'PACKAGE'`));
  const errors = [];
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(`${BASE}/admin/login`);
    await page.fill("#email", ADMIN_EMAIL);
    await page.fill("#password", ADMIN_PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL(`${BASE}/admin`);
    await page.goto(`${BASE}/admin/keuangan`);
    await page.locator("[data-testid=rate-link]").click();
    await page.waitForURL(/\/admin\/keuangan\/rate/);
    await page.goto(`${BASE}/admin/keuangan/rate?kota=manado`);

    // Rate cabang Manado: P1 = Rp150.000 + 50% add-on, P2 = Rp100.000
    const form = page.locator("[data-testid=rate-form]");
    await form.locator(`select[name=t_${p1}]`).selectOption("FLAT");
    await form.locator(`input[name=v_${p1}]`).fill("150000");
    await form.locator(`input[name=a_${p1}]`).fill("50");
    await form.locator(`select[name=t_${p2}]`).selectOption("FLAT");
    await form.locator(`input[name=v_${p2}]`).fill("100000");
    await form.locator(`input[name=a_${p2}]`).fill("0");
    await form.getByRole("button", { name: /Simpan rate cabang/ }).click();
    await seen(page.locator("[data-sonner-toast]", { hasText: "Rate cabang disimpan" }), 15000);
    ok(sql(`select count(*) from "PhotographerRate" where "cityId"='${city}' and "userId" is null and "packageId" in ('${p1}','${p2}')`) === "2", "rate cabang tersimpan untuk 2 paket");
    await page.reload();
    ok(await seen(page.locator(`[data-testid=rate-pay-${p1}]`, { hasText: "150.000" })), "pratinjau bayaran paket 1: Rp150.000");

    // Rate khusus fotografer: P1 = Rp200.000 (tanpa add-on), P2 ikut cabang
    await page.locator(`[data-testid=rate-user-${uid}]`).click();
    await page.waitForURL(/fotografer=/);
    ok(await seen(form.getByRole("button", { name: new RegExp(`Simpan rate Rate Uji ${RUN}`) })), "mode rate khusus fotografer");
    ok((await form.locator(`select[name=t_${p2}] option`).first().innerText()).includes("Ikut cabang (Rp100.000/sesi)"), "opsi kosong menunjukkan rate cabang yang diikuti");
    await form.locator(`select[name=t_${p1}]`).selectOption("FLAT");
    await form.locator(`input[name=v_${p1}]`).fill("200000");
    await form.locator(`input[name=a_${p1}]`).fill("0");
    await form.getByRole("button", { name: /Simpan rate Rate Uji/ }).click();
    await seen(page.locator("[data-sonner-toast]", { hasText: "Rate fotografer disimpan" }), 15000);
    ok(sql(`select value from "PhotographerRate" where "userId"='${uid}' and "packageId"='${p1}'`) === "200000", "rate khusus fotografer tersimpan");
    await page.reload();
    ok(await seen(page.locator(`[data-testid=rate-pay-${p1}]`, { hasText: "200.000" })) && (await page.locator(`[data-testid=rate-row-${p1}]`).innerText()).includes("rate khusus fotografer"), "pratinjau: rate khusus menimpa rate cabang");
    ok(await seen(page.locator(`[data-testid=rate-pay-${p2}]`, { hasText: "100.000" })), "paket lain tetap ikut rate cabang");

    // Pendapatan fotografer di Keuangan memakai rate paket
    const expected = 200000 + 100000;
    await page.goto(`${BASE}/admin/keuangan`);
    const row = page.locator("[data-testid=photographer-finance] tr", { hasText: `Rate Uji ${RUN}` });
    ok(await seen(row), "fotografer uji tampil di Keuangan");
    const txt = await row.innerText();
    ok(txt.includes(expected.toLocaleString("id-ID")) && txt.includes("sesuai rate paket"), `belum dicairkan = Rp${expected.toLocaleString("id-ID")} (200rb khusus + 100rb cabang)`);

    // Kosongkan rate khusus → kembali ke rate cabang (150rb + 50% add-on)
    await page.goto(`${BASE}/admin/keuangan/rate?kota=manado&fotografer=${uid}`);
    await form.locator(`select[name=t_${p1}]`).selectOption("");
    await form.getByRole("button", { name: /Simpan rate Rate Uji/ }).click();
    await seen(page.locator("[data-sonner-toast]", { hasText: "dikosongkan" }), 15000);
    ok(sql(`select count(*) from "PhotographerRate" where "userId"='${uid}'`) === "0", "rate khusus dihapus saat dikosongkan");
    await page.goto(`${BASE}/admin/keuangan`);
    const exp2 = 150000 + Math.round(addon(picks[0][0]) * 0.5) + 100000;
    ok((await row.innerText()).includes(exp2.toLocaleString("id-ID")), `kembali ke rate cabang: Rp${exp2.toLocaleString("id-ID")}`);

    // Bayar → angka dibekukan di pencairan dengan label rate per sesi
    page.once("dialog", (d) => d.accept());
    await row.locator("input[name=reference]").fill(`TRF-${RUN}`);
    await row.getByRole("button", { name: /^Bayar/ }).click();
    for (let i = 0; i < 30 && sql(`select count(*) from "Payout" where "userId"='${uid}'`) === "0"; i++) await new Promise((r) => setTimeout(r, 300));
    ok(sql(`select amount from "Payout" where "userId"='${uid}'`) === String(exp2), "pencairan sesuai rate paket");
    ok(sql(`select string_agg(pi.rule, ',' order by pi.amount) from "PayoutItem" pi join "Payout" p on p.id=pi."payoutId" where p."userId"='${uid}'`).includes("Rp150.000/sesi + 50% add-on"), "tiap sesi di pencairan mencatat rate yang dipakai");
    sql(`update "PhotographerRate" set value=999999 where "cityId"='${city}' and "userId" is null and "packageId"='${p1}'`);
    ok(sql(`select amount from "Payout" where "userId"='${uid}'`) === String(exp2), "ubah rate setelah dicairkan tidak mengubah pencairan");
    ok(errors.length === 0, "tidak ada error JS " + errors.join(" | "));
    console.log("\nSEMUA UJI RATE FOTOGRAFER LOLOS");
  } finally {
    // Bersihkan: kembalikan sesi, hapus data uji.
    for (const [id, prev, pkg] of picks) sql(`update "Booking" set "photographerId"=${prev ? `'${prev}'` : "null"}, "packageId"='${pkg}' where id='${id}'`);
    sql(`delete from "PayoutItem" where "payoutId" in (select id from "Payout" where "userId"='${uid}')`);
    sql(`delete from "Payout" where "userId"='${uid}'`);
    sql(`delete from "PhotographerRate" where "cityId"='${city}' and ("userId"='${uid}' or ("userId" is null and "packageId" in ('${p1}','${p2}')))`);
    sql(`delete from "UserRole" where "userId"='${uid}'`);
    sql(`delete from "AuditLog" where "userId"='${uid}'`);
    sql(`delete from "User" where id='${uid}'`);
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
