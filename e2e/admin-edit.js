// Uji admin: biaya tambahan & invoice baru sebelum DP, ubah nominal diskon, reschedule langsung dari admin.
//   BASE_URL=http://localhost:3000 node e2e/admin-edit.js   (server dijalankan dengan EMAIL_TRANSPORT=log)
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const DB = process.env.TEST_DATABASE_URL || "postgresql://fazt:fazt@localhost:5432/fazt";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "owner@fazt.photo";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ganti-password-ini";
const RUN = Date.now().toString(36).slice(-6).toLowerCase();
const sql = (q) => execFileSync("psql", [DB, "-qtAc", q]).toString().trim();
const seen = (loc, timeout = 10000) => loc.first().waitFor({ timeout }).then(() => true).catch(() => false);
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("✓", msg);
};
const waitEmail = async (to, kind, n = 1) => {
  for (let i = 0; i < 40; i++) {
    if (Number(sql(`select count(*) from "EmailLog" where "to"='${to}' and kind='${kind}'`)) >= n) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
};
const lastBody = (to, kind) => sql(`select coalesce(body,'') from "EmailLog" where "to"='${to}' and kind='${kind}' order by "createdAt" desc limit 1`);

(async () => {
  const city = sql(`select id||'|'||timezone from "City" where slug='manado'`).split("|");
  const pkg = sql(`select id from "Package" order by id limit 1`);
  const email = `adm-${RUN}@uji.fazt.photo`;
  const code = `FZ-T${RUN.toUpperCase()}`;
  const bid = `bk${RUN}`;
  const start = new Date(Date.now() + 20 * 86400000);
  start.setUTCHours(2, 0, 0, 0); // 10.00 WITA
  sql(`insert into "Client"(id,name,phone,email) values ('cl${RUN}','Admin Uji ${RUN}','081234${RUN.slice(0, 5).replace(/\D/g, "0")}','${email}')`);
  sql(`insert into "Booking"(id,code,"cityId","clientId","packageId","startAt","endAt",location,subtotal,total,"depositAmount","updatedAt") values ('${bid}','${code}','${city[0]}','cl${RUN}','${pkg}','${start.toISOString()}','${new Date(start.getTime() + 3600e3).toISOString()}','Pantai Malalayang',1000000,1000000,300000,now())`);
  sql(`insert into "BookingItem"(id,"bookingId",kind,"refId",name,qty,"unitPrice",amount) values ('bi${RUN}','${bid}','PACKAGE','${pkg}','Paket Uji',1,1000000,1000000)`);
  const val = (col) => sql(`select "${col}" from "Booking" where id='${bid}'`);

  const browser = await chromium.launch();
  const errors = [];
  try {
    const a = await (await browser.newContext()).newPage();
    a.on("pageerror", (e) => errors.push(e.message));
    await a.goto(`${BASE}/admin/login`);
    await a.fill("#email", ADMIN_EMAIL);
    await a.fill("#password", ADMIN_PASSWORD);
    await a.click("button[type=submit]");
    await a.waitForURL((u) => !u.pathname.includes("/login"));
    await a.goto(`${BASE}/admin/bookings/${bid}`);
    const toast = (t) => seen(a.locator("[data-sonner-toast]", { hasText: t }));

    // ── 1. Biaya tambahan sebelum DP → invoice baru ──
    const bal = a.getByTestId("balance-request");
    ok(await seen(bal.getByText("Biaya tambahan & invoice baru")), "belum DP: panel biaya tambahan & invoice baru tersedia");
    await bal.locator("#extraName").fill("Transport ke Bunaken");
    await bal.locator("#extraAmount").fill("150000");
    await bal.getByRole("button", { name: "Simpan & buat invoice baru" }).click();
    ok(await toast("Invoice baru siap: total Rp1.150.000"), "biaya tambahan tersimpan, total baru Rp1.150.000");
    ok(val("total") === "1150000" && val("status") === "PENDING_DP" && val("depositAmount") === "300000", "status tetap Menunggu DP, DP minimal tidak berubah");
    ok(await waitEmail(email, "bookingCreated"), "invoice terbaru dikirim ke email klien");
    const inv = lastBody(email, "bookingCreated");
    ok(inv.includes("Invoice kamu diperbarui") && inv.includes("Transport ke Bunaken"), "email: invoice diperbarui + rincian biaya");
    await a.reload();
    ok(await seen(a.getByTestId("extra-item").filter({ hasText: "Transport ke Bunaken" })), "biaya tambahan tampil di rincian pembayaran");

    // ── 2. Ubah nominal diskon ──
    const disc = a.getByTestId("discount-form");
    await disc.locator("#discount").fill("2000000");
    await disc.getByRole("button", { name: "Simpan diskon" }).click();
    ok(await toast("Diskon melebihi subtotal"), "diskon melebihi subtotal ditolak");
    await disc.locator("#discount").fill("100.000");
    await disc.locator("#discount-reason").fill("nego paket");
    await disc.locator("input[name=sendEmail]").check();
    await disc.getByRole("button", { name: "Simpan diskon" }).click();
    ok(await toast("Diskon Rp100.000 disimpan. Total baru Rp1.050.000"), "diskon diubah → total Rp1.050.000");
    ok(val("discountAmount") === "100000" && val("total") === "1050000", "database: diskon & total diperbarui");
    ok(await waitEmail(email, "bookingCreated", 2) && lastBody(email, "bookingCreated").includes("Diskon Rp100.000 (nego paket)"), "email invoice terbaru menyebut diskon");
    await a.reload();
    ok(await seen(a.getByTestId("due").filter({ hasText: "Rp1.050.000" })), "sisa tagihan di admin ikut berubah");
    ok(!!sql(`select id from "AuditLog" where action='booking.discount' and "entityId"='${bid}'`), "perubahan diskon tercatat di audit log");

    // ── 3. Reschedule dari admin ──
    const rs = a.getByTestId("admin-reschedule");
    ok(await seen(rs), "panel ubah jadwal admin tersedia");
    await rs.locator("#rs-date").fill("2020-01-01");
    a.once("dialog", (d) => d.accept());
    await rs.getByRole("button", { name: "Pindahkan jadwal" }).click();
    ok(await toast("Jadwal baru sudah lewat"), "jadwal yang sudah lewat ditolak");
    const nd = new Date(Date.now() + 25 * 86400000).toLocaleDateString("en-CA", { timeZone: city[1] });
    await rs.locator("#rs-date").fill(nd);
    await rs.locator("#rs-time").fill("14:00");
    await rs.locator("#rs-note").fill("permintaan klien via WhatsApp");
    a.once("dialog", (d) => d.accept());
    await rs.getByRole("button", { name: "Pindahkan jadwal" }).click();
    ok(await toast("Jadwal dipindah"), "admin memindah jadwal");
    const s2 = new Date(val("startAt") + "Z");
    const local = s2.toLocaleString("en-CA", { timeZone: city[1], hour12: false });
    ok(local.startsWith(nd) && local.includes("14:00"), `jadwal baru tersimpan (${local})`);
    ok(sql(`select extract(epoch from "endAt"-"startAt")::int from "Booking" where id='${bid}'`) === "3600", "durasi sesi tetap 1 jam");
    ok(val("rescheduleCount") === "0", "jatah reschedule klien tidak terpakai");
    ok(sql(`select status||'|'||reason from "RescheduleRequest" where "bookingId"='${bid}'`) === "APPROVED|Diubah oleh tim Fazt: permintaan klien via WhatsApp", "riwayat reschedule tercatat");
    ok(await waitEmail(email, "rescheduleApproved"), "email jadwal baru ke klien");
    await a.reload();
    ok(await seen(a.getByTestId("admin-reschedules").getByText("Diubah oleh tim Fazt")), "admin: riwayat menampilkan 'Diubah oleh tim Fazt'");

    // ── 4. Halaman klien ikut terbarui ──
    const c = await (await browser.newContext()).newPage();
    await c.goto(`${BASE}/b/${code}`);
    ok(await seen(c.getByText("Rp1.050.000")), "halaman booking klien menampilkan total baru");
    const pdf = await c.request.get(`${BASE}/api/b/${code}/invoice`);
    ok(pdf.status() === 200 && pdf.headers()["content-type"].includes("pdf"), "invoice PDF terbaru bisa di-download");

    // ── 5. Setelah DP: diskon tidak boleh membuat total < terbayar ──
    sql(`update "Booking" set status='CONFIRMED', "paidAmount"=1000000 where id='${bid}'`);
    await a.reload();
    await a.getByTestId("discount-form").locator("#discount").fill("200000");
    await a.getByTestId("discount-form").getByRole("button", { name: "Simpan diskon" }).click();
    ok(await toast("lebih kecil dari yang sudah dibayar"), "diskon yang membuat total < terbayar ditolak");

    ok(errors.length === 0, "tidak ada error JS di halaman admin" + (errors.length ? `: ${errors[0]}` : ""));
    console.log("\nSEMUA UJI EDIT BOOKING ADMIN LOLOS");
  } finally {
    await browser.close();
    sql(`update "Booking" set status='CANCELLED' where id='${bid}'`);
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
