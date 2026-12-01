// Uji pilihan jam & kapasitas fotografer + add-on berjumlah.
// Skenario owner: 2 fotografer di satu kota; A tidak bisa 15:00–18:00, B bisa → klien tetap bisa pilih 15:00.
//   BASE_URL=http://localhost:3000 node e2e/slots.js   (server uji)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const RUN = Date.now().toString(36).slice(-5).toLowerCase();
const OFF = 400 + Math.floor(Math.random() * 5000);
const DATE = new Date(Date.now() + OFF * 86400000).toISOString().slice(0, 10);
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
// Kolom waktu disimpan UTC (timestamp tanpa zona): jam WITA dikurangi 8 jam.
const wita = (hhmm) => `(timestamp '${DATE} ${hhmm}:00' - interval '8 hours')`;

(async () => {
  const slug = `slot-${RUN}`;
  // Isolasi: hanya fotografer A & B uji ini yang menerima sesi.
  sql(`UPDATE "User" SET "takesSessions" = false`);
  const pkg = sql(`select p.id from "Package" p join "Service" s on s.id=p."serviceId" where s.slug='personal' limit 1`);
  const role = sql(`select id from "Role" where key='photographer'`);
  const cityId = sql(`insert into "City"(id, slug, name, timezone, "bufferMinutes", "openTime", "closeTime", "slotStepMin", "updatedAt") values ('c${RUN}', '${slug}', 'Slot ${RUN}', 'Asia/Makassar', 60, '07:00', '18:00', 60, now()) returning id`).split("\n")[0];
  sql(`insert into "Price"(id, "cityId", "packageId", amount, "updatedAt") values ('pr${RUN}', '${cityId}', '${pkg}', 360000, now())`);
  const addOn = sql(`insert into "AddOn"(id, name, "maxQty", "unitLabel", sort) values ('ad${RUN}', 'Tambahan orang ${RUN}', 5, 'orang', 9) returning id`).split("\n")[0];
  sql(`insert into "Price"(id, "cityId", "addOnId", amount, "updatedAt") values ('pa${RUN}', '${cityId}', '${addOn}', 50000, now())`);
  for (const k of ["a", "b"]) {
    sql(`insert into "User"(id, email, name, "passwordHash", "takesSessions") values ('u${k}${RUN}', 'fg-${k}-${RUN}@uji.fazt.photo', 'Fotografer ${k.toUpperCase()} ${RUN}', 'x', true)`);
    sql(`insert into "UserRole"(id, "userId", "roleId", "cityId") values ('r${k}${RUN}', 'u${k}${RUN}', '${role}', '${cityId}')`);
  }
  // A tidak bisa 15:00–18:00.
  sql(`insert into "TimeBlock"(id, "userId", "startAt", "endAt", reason) values ('ba${RUN}', 'ua${RUN}', ${wita("15:00")}, ${wita("18:00")}, 'uji')`);

  const browser = await chromium.launch();
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
  try {
    const api = await (await page.request.get(`${BASE}/api/public/slots?kota=${slug}&paket=${pkg}&tanggal=${DATE}`)).json();
    ok(api.available.length === 11 && api.available.some((s) => s.time === "15:00") && api.available[0].bookingUrl.includes("jam=07:00"), "API jam tersedia: 07:00–17:00 (interval 60 mnt), 15:00 tetap ada");

    await page.goto(`${BASE}/kota/${slug}/booking?paket=${pkg}`);
    await page.fill("#date", DATE);
    await page.locator('[data-slot="15:00"]').waitFor();
    ok(!(await page.locator('[data-slot="15:00"]').isDisabled()), "A tidak bisa 15:00–18:00, B bisa → klien tetap bisa pilih 15:00");
    ok(!(await page.locator('[data-slot="17:00"]').isDisabled()) && !(await page.locator('[data-slot="17:30"]').count()), "slot terakhir 17:00 (sesi 30 mnt selesai ≤ 18:00, interval 60)");

    // Add-on berjumlah: tambahan orang × 3.
    const row = page.locator("[data-testid=addon]", { hasText: `Tambahan orang ${RUN}` });
    for (let i = 0; i < 3; i++) await row.getByRole("button", { name: /^Tambah / }).click();
    ok((await row.locator(`[data-testid=addon-qty-${addOn}]`).innerText()) === "3", "add-on bisa ditambah lebih dari 1 (× 3)");
    ok(await seen(page.locator("[data-testid=estimate]", { hasText: "Rp510.000" })), "estimasi: 360.000 + 3 × 50.000 = Rp510.000");
    await page.locator('[data-slot="15:00"]').click();
    ok(await seen(page.locator("[data-testid=picked-slot]", { hasText: "15:00" })), "jam terpilih tampil di ringkasan");
    await page.fill("#location", "Taman");
    await page.fill("#name", `Slot ${RUN}`);
    await page.fill("#phone", "081234567890");
    await page.fill("#email", `slot-${RUN}@uji.fazt.photo`);
    await page.fill("#password", "rahasia88");
    await page.getByRole("button", { name: "Kirim booking" }).click();
    await page.waitForURL(/\/b\/FZ-/);
    const code = page.url().split("/b/")[1];
    ok(await seen(page.locator("[data-testid=invoice]", { hasText: "Rp510.000" })) && (await seen(page.locator("[data-testid=invoice]", { hasText: "× 3 orang" }))), "invoice: Tambahan orang × 3 orang, total Rp510.000");
    const assigned = sql(`select coalesce("photographerId",'(kosong)') from "Booking" where code='${code}'`);
    ok(assigned === `ub${RUN}`, `booking otomatis ditugaskan ke B (satu-satunya yang bebas) [dapat: ${assigned}]`);

    // Sekarang A (diblok) & B (sudah ada sesi) sama-sama tidak bisa → 15:00 tertutup.
    const p2 = await (await browser.newContext()).newPage();
    await p2.goto(`${BASE}/kota/${slug}/booking?paket=${pkg}`);
    await p2.fill("#date", DATE);
    await p2.locator('[data-slot="15:00"]').waitFor();
    ok(await p2.locator('[data-slot="15:00"]').isDisabled(), "semua fotografer tidak bisa jam 15:00 → tidak bisa dipilih");
    ok(await p2.locator('[data-slot="16:00"]').isDisabled(), "jeda antar sesi 60 mnt: B baru bisa lagi setelah 16:30 → 16:00 tertutup");
    ok(!(await p2.locator('[data-slot="14:00"]').isDisabled()), "14:00 tetap bisa (A bebas sebelum 15:00)");
    ok(!(await p2.locator('[data-slot="17:00"]').isDisabled()), "17:00 bisa lagi (B bebas setelah sesi + jeda)");

    // Jeda bisa diatur: jadi 0 menit → 16:00 terbuka untuk B.
    sql(`update "City" set "bufferMinutes"=0 where id='${cityId}'`);
    await p2.reload();
    await p2.fill("#date", DATE);
    await p2.locator('[data-slot="16:00"]').waitFor();
    ok(!(await p2.locator('[data-slot="16:00"]').isDisabled()), "jeda antar sesi diatur 0 → 16:00 terbuka");

    // Fotografer B tidak lagi melayani kota ini → kapasitas tinggal A.
    sql(`update "User" set "serviceCityIds"='{other-city}' where id='ub${RUN}'`);
    await p2.reload();
    await p2.fill("#date", DATE);
    await p2.locator('[data-slot="16:00"]').waitFor();
    ok(await p2.locator('[data-slot="16:00"]').isDisabled(), "area fotografer: B tidak melayani kota ini → 16:00 tertutup (A diblok)");
    sql(`update "User" set "serviceCityIds"='{}' where id='ub${RUN}'`);

    // Panel: informasi kapasitas kota.
    const owner = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    await owner.goto(`${BASE}/admin/login`);
    await owner.fill("#email", ADMIN_EMAIL);
    await owner.fill("#password", ADMIN_PASSWORD);
    await owner.click("button[type=submit]");
    await owner.waitForURL(`${BASE}/admin`);
    await owner.goto(`${BASE}/admin/kota`);
    const det = owner.locator("details", { hasText: `Slot ${RUN}` });
    await det.locator("summary").click();
    ok(await seen(det.locator("[data-testid=city-capacity]", { hasText: "Maks. 2 sesi bersamaan" })), "halaman Kota: 2 fotografer, maks. 2 sesi bersamaan");
    ok((await det.locator("input[name=openTime]").inputValue()) === "07:00" && (await det.locator("select[name=slotStepMin]").inputValue()) === "60", "jam buka & interval slot bisa diatur per kota");
  } finally {
    sql(`delete from "Booking" where "cityId"='${cityId}'`);
    sql(`delete from "City" where id='${cityId}'`);
    sql(`delete from "AddOn" where id='${addOn}'`);
    sql(`delete from "User" where id in ('ua${RUN}','ub${RUN}')`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI SLOT & KAPASITAS LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
