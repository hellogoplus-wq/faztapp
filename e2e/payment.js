// Uji pembayaran online Sakurupiah (server tiruan): pilih channel → invoice → callback ber-signature → booking terkonfirmasi.
// Server app harus jalan dengan SAKURUPIAH_API_ID=ID-TEST SAKURUPIAH_API_KEY=kunci-uji SAKURUPIAH_BASE_URL=http://localhost:4777 EMAIL_TRANSPORT=log
//   node e2e/sakurupiah-mock.js 4777 & BASE_URL=http://localhost:3000 node e2e/payment.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const crypto = require("crypto");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const MOCK = process.env.MOCK_URL || "http://localhost:4777";
const KEY = process.env.SAKURUPIAH_API_KEY || "kunci-uji";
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
const toast = (page, text) => seen(page.locator("[data-sonner-toast]", { hasText: text }), 15000);
const callback = async (body, sig) => {
  const raw = JSON.stringify(body);
  const r = await fetch(`${BASE}/api/payments/sakurupiah/callback`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Callback-Event": "payment_status", "X-Callback-Signature": sig ?? crypto.createHmac("sha256", KEY).update(raw).digest("hex") },
    body: raw,
  });
  return { status: r.status, json: await r.json() };
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp = { width: 430, height: 932 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    p.route("https://sakurupiah.id/qr/**", (r) => r.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64") }));
    return p;
  };
  const c = await ctx();
  await c.goto(`${BASE}/kota/manado`);
  await c.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
  await c.waitForURL(/\/booking/);
  await c.fill("#date", day(1));
  await c.locator(`[data-slot="10:00"]`).click();
  await c.fill("#location", "Taman Kesatuan Bangsa");
  await c.fill("#name", `Bayar ${RUN}`);
  await c.fill("#phone", "081234567890");
  const email = `bayar-${RUN}@uji.fazt.photo`;
  await c.fill("#email", email);
  await c.fill("#password", "rahasia88");
  await c.getByRole("button", { name: "Kirim booking" }).click();
  await c.waitForURL(/\/b\/FZ-/);
  const code = c.url().split("/b/")[1].split("?")[0];
  const [total, dp] = sql(`select total||'|'||"depositAmount" from "Booking" where code='${code}'`).split("|").map(Number);

  const pay = c.locator("[data-testid=online-pay]");
  ok(await seen(pay), "halaman booking: panel 'Bayar online'");
  ok(await seen(pay.getByRole("radio", { name: /Bayar DP/ })) && await seen(pay.getByRole("radio", { name: /Bayar lunas/ })), "pilihan bayar DP atau lunas");
  ok((await pay.locator("[data-testid=pay-channel]").count()) === 4, "channel aktif tampil (QRIS, VA, e-wallet), channel offline disembunyikan");
  // QRISMU: qr berupa link gambar → ditampilkan apa adanya (tidak di-encode ulang jadi QR palsu). Lalu ganti metode.
  await pay.locator("[data-testid=pay-channel][data-code=QRISMU]").click();
  const img = c.locator("[data-testid=online-qr]");
  ok(await seen(img, 15000) && (await img.getAttribute("src")).startsWith("https://sakurupiah.id/qr/"), "QR dari link Sakurupiah ditampilkan apa adanya (bisa di-scan)");
  await c.getByRole("button", { name: "Ganti metode" }).click();
  ok(await seen(c.locator("[data-testid=online-pay]"), 15000), "ganti metode → kembali ke pilihan channel tanpa error");
  // E-wallet: link aplikasi di kolom nomor bayar → tombol "Bayar di aplikasi", bukan teks panjang.
  await c.locator("[data-testid=pay-channel][data-code=DANA]").click();
  ok(await seen(c.locator("[data-testid=online-paylink]"), 15000) && !(await c.locator("[data-testid=online-payno]").count()), "e-wallet: tombol 'Bayar di aplikasi' (link tidak tampil sebagai teks)");
  ok((await c.evaluate(() => document.documentElement.scrollWidth)) <= 430, "halaman tidak melebar di HP");
  await c.getByRole("button", { name: "Ganti metode" }).click();
  await c.locator("[data-testid=online-pay]").waitFor();
  await pay.locator("[data-testid=pay-channel][data-code=QRIS]").click();
  const inv = c.locator("[data-testid=online-invoice]");
  ok(await seen(inv.locator("[data-testid=online-qr]"), 15000), "invoice QRIS dibuat → kode QR tampil (signature diterima Sakurupiah)");
  ok((await inv.locator("[data-testid=online-amount]").innerText()).includes(dp.toLocaleString("id-ID")), `nominal DP ${dp}`);
  const op = sql(`select "merchantRef"||'|'||"trxId" from "OnlinePayment" o join "Booking" b on b.id=o."bookingId" where b.code='${code}' and o.method='QRIS'`).split("|");
  const last = await (await fetch(`${MOCK}/_last`)).json();
  ok(last.callback_url === `${process.env.APP_URL || BASE}/api/payments/sakurupiah/callback` || last.callback_url.endsWith("/api/payments/sakurupiah/callback"), "callback_url dikirim ke Sakurupiah");

  ok((await callback({ trx_id: op[1], merchant_ref: op[0], status: "berhasil", status_kode: 1 }, "deadbeef")).status === 401, "callback dengan signature palsu ditolak");
  const cb = await callback({ trx_id: op[1], merchant_ref: op[0], status: "berhasil", status_kode: 1 });
  ok(cb.status === 200 && cb.json.success === true, "callback valid diterima (success: true)");
  ok((await callback({ trx_id: op[1], merchant_ref: op[0], status: "berhasil", status_kode: 1 })).json.success === true, "callback ganda aman");
  ok(sql(`select count(*)||'|'||sum(amount) from "Payment" p join "Booking" b on b.id=p."bookingId" where b.code='${code}'`) === `1|${dp}`, "pembayaran tercatat sekali (tidak dobel)");
  ok(sql(`select status from "Booking" where code='${code}'`) === "CONFIRMED", "booking otomatis terkonfirmasi");
  ok(await seen(c.locator("[data-testid=online-pay]"), 20000), "halaman klien berubah otomatis (tanpa reload) → tersisa pelunasan");
  for (let i = 0; i < 30 && !sql(`select id from "EmailLog" where "to"='${email}' and kind='paymentReceived' limit 1`); i++) await new Promise((r) => setTimeout(r, 300));
  ok(!!sql(`select id from "EmailLog" where "to"='${email}' and kind='paymentReceived' limit 1`), "email 'Pembayaran diterima' ke klien");

  // Pelunasan via VA, status dicek manual ("Saya sudah bayar") tanpa callback.
  await c.locator("[data-testid=pay-channel][data-code=BRIVA]").click();
  ok(await seen(c.locator("[data-testid=online-payno]", { hasText: "12412512811635242712" }), 15000), "invoice VA: nomor Virtual Account tampil");
  ok((await c.evaluate(() => document.documentElement.scrollWidth)) <= 430, "nomor VA panjang tidak membuat halaman melebar");
  const trx2 = sql(`select "trxId" from "OnlinePayment" o join "Booking" b on b.id=o."bookingId" where b.code='${code}' and o.method='BRIVA'`);
  await c.getByRole("button", { name: "Saya sudah bayar" }).click();
  ok(await toast(c, "belum terdeteksi"), "belum bayar → 'belum terdeteksi'");
  await fetch(`${MOCK}/_set?trx=${trx2}&status=berhasil`);
  await c.getByRole("button", { name: "Saya sudah bayar" }).click();
  ok(await toast(c, "Pembayaran diterima"), "sudah bayar → cek status ke Sakurupiah → diterima");
  ok(sql(`select "paidAmount" from "Booking" where code='${code}'`) === String(total), "booking lunas");
  await c.reload();
  ok(!(await seen(c.locator("[data-testid=online-pay]"), 2000)), "panel bayar hilang setelah lunas");
  const pdf = await c.request.get(`${BASE}${await c.locator("[data-testid=invoice-download]").getAttribute("href")}`);
  const pdfText = (await pdf.body()).toString("latin1");
  ok(pdf.ok() && pdfText.startsWith("%PDF") && pdf.headers()["content-disposition"].includes(`Invoice-${code}.pdf`), "invoice bisa di-download sebagai PDF");
  ok(pdfText.includes("(LUNAS)") && pdfText.includes(`(${code})`), "invoice PDF berisi kode booking & status LUNAS");

  const owner = await ctx({ width: 1360, height: 900 });
  await owner.goto(`${BASE}/admin/login`);
  await owner.fill("#email", ADMIN_EMAIL);
  await owner.fill("#password", ADMIN_PASSWORD);
  await owner.click("button[type=submit]");
  await owner.waitForURL(`${BASE}/admin`);
  await owner.goto(`${BASE}/admin/pembayaran`);
  ok(await seen(owner.locator("[data-testid=gateway-status]", { hasText: "Terhubung" })), "admin: status Sakurupiah terhubung");
  ok(await seen(owner.locator("[data-testid=gateway-balance]", { hasText: "1.050.000" })), "admin: saldo merchant");
  ok(await seen(owner.locator("[data-testid=online-transactions]", { hasText: code })), "admin: daftar transaksi online");
  await owner.goto(`${BASE}/admin/bookings?q=${code}`);
  await owner.locator("tbody a").first().click();
  ok(await seen(owner.locator("[data-testid=admin-online-payments]", { hasText: "lunas" })), "admin booking: riwayat invoice online");

  // Tagihan pelunasan baru: admin tambah biaya tambahan → email + WA berisi link bayar → klien bayar via gateway.
  const bal = owner.locator("[data-testid=balance-request]");
  ok(await seen(bal), "admin booking: panel 'Tagihan pelunasan'");
  await bal.locator("#extraName").fill("Transport ke Bunaken");
  await bal.locator("#extraAmount").fill("150000");
  await bal.getByRole("button", { name: /Tambah biaya & kirim tagihan/ }).click();
  ok(await toast(owner, "Tagihan Rp"), "tagihan dibuat (toast)");
  const taxed = sql(`select total from "Booking" where code='${code}'`);
  ok(Number(taxed) - total >= 150000, `biaya tambahan masuk ke total (${total} → ${taxed})`);
  ok(sql(`select count(*) from "BookingItem" i join "Booking" b on b.id=i."bookingId" where b.code='${code}' and i.kind='EXTRA' and i.name='Transport ke Bunaken'`) === "1", "item 'Transport ke Bunaken' tercatat di booking");
  for (let i = 0; i < 30 && !sql(`select id from "EmailLog" where "to"='${email}' and kind='balanceRequest' limit 1`); i++) await new Promise((r) => setTimeout(r, 300));
  ok(!!sql(`select id from "EmailLog" where "to"='${email}' and kind='balanceRequest' limit 1`), "email tagihan pelunasan terkirim ke klien");
  // Salah klik: kirim lagi dengan biaya yang sama → ditolak, tidak dobel.
  await owner.reload();
  await bal.locator("#extraName").fill("Transport ke Bunaken");
  await bal.locator("#extraAmount").fill("150000");
  await bal.getByRole("button", { name: /kirim tagihan/i }).click();
  ok(await toast(owner, "baru saja ditambahkan"), "biaya yang sama dikirim dua kali → ditolak");
  // Kirim ulang tagihan (tanpa biaya baru) → email menegaskan tagihan terbaru yang berlaku.
  await bal.locator("#extraName").fill("");
  await bal.locator("#extraAmount").fill("");
  await bal.getByRole("button", { name: /kirim tagihan/i }).click();
  ok(await toast(owner, "Tagihan Rp"), "kirim ulang tagihan");
  for (let i = 0; i < 30 && sql(`select count(*) from "EmailLog" where "to"='${email}' and kind='balanceRequest'`) < "2"; i++) await new Promise((r) => setTimeout(r, 300));
  ok(sql(`select body from "EmailLog" where "to"='${email}' and kind='balanceRequest' order by "createdAt" desc limit 1`).includes("menggantikan tagihan sebelumnya"), "email tagihan kedua: bayar sesuai tagihan terbaru");
  ok(!sql(`select body from "EmailLog" where "to"='${email}' and kind='balanceRequest' order by "createdAt" asc limit 1`).includes("menggantikan"), "email tagihan pertama tanpa catatan itu");
  ok(sql(`select count(*) from "BookingItem" i join "Booking" b on b.id=i."bookingId" where b.code='${code}' and i.kind='EXTRA'`) === "1", "biaya tambahan tidak dobel");
  // Biaya dobel yang sudah terlanjur masuk → bisa dihapus, total dihitung ulang.
  const bidX = sql(`select id from "Booking" where code='${code}'`);
  sql(`insert into "BookingItem"(id,"bookingId",kind,"refId",name,qty,"unitPrice",amount) values ('x${Date.now()}','${bidX}','EXTRA','uji','Overtime dobel',1,50000,50000)`);
  sql(`update "Booking" set total=total+50000, subtotal=subtotal+50000 where id='${bidX}'`);
  await owner.reload();
  const dupRow = owner.locator("[data-testid=extra-item]", { hasText: "Overtime dobel" });
  ok(await seen(dupRow), "biaya tambahan tampil dengan tombol hapus");
  owner.once("dialog", (d) => d.accept());
  await dupRow.getByRole("button", { name: /Hapus biaya/ }).click();
  for (let i = 0; i < 30 && sql(`select count(*) from "BookingItem" where "bookingId"='${bidX}' and name='Overtime dobel'`) !== "0"; i++) await new Promise((r) => setTimeout(r, 300));
  ok(sql(`select total from "Booking" where id='${bidX}'`) === taxed, `hapus biaya dobel: total kembali ${taxed}`);
  await owner.reload();
  const wa = await owner.locator("[data-testid=balance-wa]").getAttribute("href");
  ok(decodeURIComponent(wa).includes(`/b/${code}?bayar=1#bayar`) && decodeURIComponent(wa).includes("Sisa pelunasan"), "tombol WhatsApp berisi sisa tagihan & link bayar");
  ok(await seen(owner.getByText(/Terakhir dikirim/)), "admin: catatan kapan tagihan terakhir dikirim");
  const link = await owner.locator("[data-testid=balance-link]").getAttribute("href");
  await c.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
  const pay2 = c.locator("[data-testid=online-pay]");
  ok(await seen(pay2, 15000), "link tagihan → panel bayar online muncul lagi (tanpa login)");
  ok(await seen(pay2.locator("[data-testid=pay-single]", { hasText: "Pelunasan" })) && (await pay2.innerText()).includes("150.000"), "pilihan Pelunasan dengan sisa tagihan Rp150.000");
  await pay2.locator("[data-testid=pay-channel][data-code=QRIS]").click();
  ok(await seen(c.locator("[data-testid=online-qr]"), 15000), "invoice QRIS pelunasan dibuat");
  const op3 = sql(`select "merchantRef"||'|'||"trxId"||'|'||amount from "OnlinePayment" o join "Booking" b on b.id=o."bookingId" where b.code='${code}' and o.status='PENDING' order by o."createdAt" desc limit 1`).split("|");
  ok(Number(op3[2]) === Number(taxed) - total && op3[0].includes("-PL-"), `invoice gateway untuk sisa ${op3[2]} (jenis pelunasan)`);
  ok((await callback({ trx_id: op3[1], merchant_ref: op3[0], status: "berhasil", status_kode: 1 })).json.success === true, "callback pelunasan diterima");
  ok(sql(`select ("paidAmount" = total)::text from "Booking" where code='${code}'`) === "true", "booking lunas lagi setelah bayar tagihan baru");

  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI PEMBAYARAN ONLINE LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
