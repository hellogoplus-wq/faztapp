// Uji rekrutmen fotografer (daftar → WA → interview → terima → login portal) + email tim saat booking baru.
// Server uji harus dijalankan dengan EMAIL_TRANSPORT=log.
//   BASE_URL=http://localhost:3000 node e2e/recruit.js
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");

const BASE = process.env.BASE_URL || "http://localhost:3000";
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
  const email = `pelamar-${RUN}@uji.fazt.photo`;
  const name = `Rekrut ${RUN}`;
  const browser = await chromium.launch();
  const errors = [];
  const ctx = async (vp = { width: 1360, height: 900 }) => {
    const p = await (await browser.newContext({ viewport: vp })).newPage();
    p.on("pageerror", (e) => errors.push(`${p.url()} → ${e.message.slice(0, 90)}`));
    return p;
  };
  try {
    // ── Halaman daftar ──
    const a = await ctx({ width: 430, height: 932 });
    await a.goto(`${BASE}/`);
    await a.getByRole("link", { name: "Jadi fotografer Fazt" }).click();
    await a.waitForURL(/jadi-fotografer/);
    ok((await a.title()).includes("Jadi Fotografer Fazt"), "halaman Jadi Fotografer (link dari footer)");
    for (const t of ["Jadwal atur sendiri", "Tarik pendapatan kapan saja", "100% bisa ditracking"]) ok(await seen(a.locator("[data-testid=join-benefits]", { hasText: t })), `keunggulan: ${t}`);
    await a.fill("#name", name);
    await a.fill("#phone", "081298765432");
    await a.fill("#email", email);
    await a.locator("#cityId").selectOption({ label: "Manado" });
    await a.fill("#instagram", `@rekrut${RUN}`);
    await a.fill("#portfolioUrl", "https://example.com/portfolio");
    await a.fill("#gear", "Sony A7 III, 35mm f/1.8");
    await a.fill("#experience", "3 tahun foto wisuda dan keluarga");
    await a.fill("#shootRate30", "150.000");
    await a.fill("#shootRate60", "250000");
    await a.fill("#shootRate120", "450.000");
    await a.check("input[name=agree]");
    await a.getByRole("button", { name: "Kirim pendaftaran" }).click();
    ok(await seen(a.locator("[data-testid=apply-sent]"), 15000), "pendaftaran terkirim");
    ok(!!(await waitFor(() => sql(`select id from "EmailLog" where "to"='${email}' and kind='applicant_received' limit 1`))), "email konfirmasi ke pendaftar");
    ok(!!(await waitFor(() => sql(`select id from "EmailLog" where "to"='${ADMIN_EMAIL}' and kind='teamNewApplication' and subject like '%${name}%' limit 1`))), "email 'pendaftar baru' ke owner");
    await a.goto(`${BASE}/jadi-fotografer`);
    await a.fill("#name", name);
    await a.fill("#phone", "081298765432");
    await a.fill("#email", email);
    await a.locator("#cityId").selectOption({ label: "Manado" });
    await a.fill("#gear", "Sony A7 III");
    await a.fill("#experience", "3 tahun foto wisuda dan keluarga");
    await a.check("input[name=agree]");
    await a.getByRole("button", { name: "Kirim pendaftaran" }).click();
    ok(await toast(a, "sudah mendaftar"), "daftar ganda dengan email sama ditolak");

    // ── Owner memproses ──
    const owner = await ctx();
    await owner.goto(`${BASE}/admin/login`);
    await owner.fill("#email", ADMIN_EMAIL);
    await owner.fill("#password", ADMIN_PASSWORD);
    await owner.click("button[type=submit]");
    await owner.waitForURL(`${BASE}/admin`);
    await owner.getByRole("button", { name: /Notifikasi/ }).click();
    ok(await seen(owner.getByText(/pendaftar fotografer baru/)), "notifikasi admin: pendaftar baru");
    await owner.goto(`${BASE}/admin/pelamar`);
    const card = owner.locator("[data-testid=applicant]", { hasText: name });
    ok(await seen(card), "owner melihat pendaftar di menu Pendaftar fotografer");
    ok(await seen(card.locator("[data-testid=applicant-rates]", { hasText: "30 menit Rp150.000 · 60 menit Rp250.000 · 120 menit Rp450.000" })), "rate shoot only 30/60/120 menit tampil di kartu pendaftar");
    const wa = await card.locator("[data-testid=applicant-wa]").getAttribute("href");
    ok(wa.startsWith("https://api.whatsapp.com/send?phone=6281298765432&text="), "tombol Chat WhatsApp ke nomor pendaftar (format 62)");

    await card.getByLabel("Catatan (hasil chat / interview)").fill("Ramah, portfolio wisuda bagus");
    await card.getByRole("button", { name: "Simpan catatan" }).click();
    ok(await toast(owner, "Catatan disimpan"), "catatan + tandai sudah dihubungi");
    ok(await seen(card.locator("[data-testid=applicant-status]", { hasText: "Sudah dihubungi" })), "status: Sudah dihubungi");

    await card.getByLabel("Tanggal").fill(day(2));
    await card.getByLabel(/^Jam/).fill("14:30");
    await card.getByLabel(/Link Zoom/).fill("https://zoom.us/j/123456789");
    await card.getByRole("button", { name: "Jadwalkan interview" }).click();
    ok(await toast(owner, "undangan dikirim"), "jadwalkan interview Zoom");
    ok(await seen(card.locator("[data-testid=interview-info]", { hasText: "14.30" })), "info interview + link Google Calendar tampil");
    const inv = await waitFor(() => sql(`select body from "EmailLog" where "to"='${email}' and kind='applicant_interview' limit 1`));
    ok(inv.includes("zoom.us/j/123456789") && inv.includes("calendar.google.com"), "email undangan interview berisi link Zoom + Google Calendar");

    owner.once("dialog", (d) => d.accept());
    await card.getByRole("button", { name: "Terima & buat akun" }).click();
    ok(await toast(owner, "diterima"), "owner menerima pendaftar");
    ok(sql(`select u."takesSessions"::text||'|'||c.name from "User" u join "UserRole" ur on ur."userId"=u.id join "Role" r on r.id=ur."roleId" left join "City" c on c.id=ur."cityId" where u.email='${email}' and r.key='photographer'`) === "true|Manado", "akun fotografer dibuat (kota Manado, menerima sesi)");
    ok(!!(await waitFor(() => sql(`select id from "EmailLog" where "to"='${email}' and kind='applicant_approved' limit 1`))), "email sambutan ke fotografer baru");

    // ── Fotografer baru membuat password via OTP lalu masuk portal ──
    const f = await ctx({ width: 430, height: 932 });
    await f.goto(`${BASE}/admin/lupa-password`);
    await f.fill("#rp-email", email);
    await f.getByRole("button", { name: "Kirim kode OTP" }).click();
    const body = await waitFor(() => sql(`select body from "EmailLog" where "to"='${email}' and kind='otp' order by "createdAt" desc limit 1`));
    const otp = (body.match(/\b\d{6}\b/) || [])[0];
    await f.fill("#rp-code", otp);
    await f.fill("#rp-pass", "fotobaru88");
    await f.getByRole("button", { name: "Simpan password baru" }).click();
    ok(await f.waitForURL(/\/fotografer/, { timeout: 15000 }).then(() => true, () => false), "fotografer baru buat password lewat OTP → masuk portal fotografer");

    // ── Rate shoot only di profil ──
    await f.goto(`${BASE}/fotografer/profil`);
    ok((await f.inputValue("#shootRate60")) === "250.000", "rate dari pendaftaran terbawa ke profil fotografer");
    await f.fill("#shootRate60", "275.000");
    await f.fill("#shootRate120", "");
    await f.getByRole("button", { name: "Simpan profil" }).click();
    ok(await toast(f, "Profil disimpan"), "fotografer mengubah rate shoot only");
    await owner.goto(`${BASE}/admin/fotografer`);
    ok(await seen(owner.locator("[data-testid=photographer-card]", { hasText: name }).getByText("30 menit Rp150.000 · 60 menit Rp275.000", { exact: false })), "daftar Fotografer menampilkan rate terbaru");
    await f.goto(`${BASE}/fotografer`);

    // ── S&K mitra + batas upload ──
    ok(await seen(f.locator("[data-testid=terms-banner]")), "portal: banner wajib setujui S&K mitra");
    const uid = sql(`select id from "User" where email='${email}'`);
    const city = sql(`select id from "City" where slug='manado'`);
    const pkg = sql(`select p.id from "Package" p join "Service" s on s.id=p."serviceId" where s.slug='personal' limit 1`);
    sql(`insert into "Client"(id, name, phone) values ('rc${RUN}', 'Telat ${RUN}', '081200000000')`);
    sql(`insert into "Booking"(id, code, "cityId", "clientId", "packageId", "startAt", "endAt", location, status, subtotal, total, "depositAmount", "paidAmount", "photographerId", "photographerStatus", "shotAt", "checkedInAt", "checkedOutAt", "updatedAt")
         values ('rb${RUN}', 'FZ-RT${RUN.toUpperCase()}', '${city}', 'rc${RUN}', '${pkg}', now() - interval '7 hours', now() - interval '6 hours', 'Uji', 'SHOT', 360000, 360000, 150000, 150000, '${uid}', 'ACCEPTED', now() - interval '6 hours', now() - interval '7 hours', now() - interval '6 hours', now())`);
    await f.reload();
    ok(await seen(f.locator("[data-testid=upload-due]", { hasText: "Telat upload" })), "portal: sesi lewat batas upload ditandai 'Telat upload'");
    await owner.goto(`${BASE}/admin`);
    await owner.getByRole("button", { name: /Notifikasi/ }).click();
    ok(await seen(owner.getByText(`File belum diupload: Telat ${RUN}`)), "notifikasi admin: file belum diupload");
    await f.goto(`${BASE}/fotografer/sesi/rb${RUN}`);
    await f.getByLabel("Link folder file mentah").fill("https://drive.google.com/drive/folders/uji");
    await f.getByRole("button", { name: "Simpan link" }).click();
    await f.waitForTimeout(800);
    await f.reload();
    ok(await seen(f.locator("[data-testid=upload-due]", { hasText: "File diterima" })), "link Drive tersimpan → 'File diterima' (tercatat telat)");
    await f.goto(`${BASE}/fotografer/syarat`);
    ok(await seen(f.locator("[data-testid=terms-doc]", { hasText: "Penyerahan file foto" })), "halaman S&K mitra di portal");
    const acc = f.locator("[data-testid=terms-accept]").first();
    await acc.locator("input[name=agree]").check();
    await acc.getByRole("button", { name: "Saya setuju" }).click();
    ok(await seen(f.locator("[data-sonner-toast]", { hasText: "sudah bisa menerima sesi" })), "mitra menyetujui S&K");
    ok(sql(`select ("termsVersion" is not null and "termsAcceptedAt" is not null)::text from "User" where id='${uid}'`) === "true", "persetujuan tercatat (versi + waktu + IP)");
    await owner.goto(`${BASE}/admin/fotografer`);
    const pc = owner.locator("[data-testid=photographer-card]", { hasText: name });
    ok(await seen(pc.locator("[data-testid=terms-status]", { hasText: "disetujui" })), "owner melihat status S&K mitra");
    ok(await seen(pc.getByText("0%", { exact: true })), "owner melihat ketepatan upload (0% karena telat)");

    // ── Halaman legal publik ──
    for (const [path, h] of [["/syarat", "Syarat Layanan"], ["/privasi", "Kebijakan Privasi"], ["/syarat-fotografer", "Syarat & Ketentuan Mitra Fotografer"]]) {
      await a.goto(`${BASE}${path}`);
      ok(await seen(a.getByRole("heading", { level: 1, name: h })), `halaman ${path}`);
    }
    await a.goto(`${BASE}/`);
    ok(await seen(a.locator("footer").getByRole("link", { name: "Kebijakan Privasi" })), "footer: link Syarat & Privasi");

    // ── Email tim saat booking baru ──
    const c = await ctx({ width: 430, height: 932 });
    await c.goto(`${BASE}/kota/manado`);
    await c.locator("[data-testid=package]", { hasText: "1 jam" }).first().getByRole("link", { name: "Booking" }).click();
    await c.waitForURL(/\/booking/);
    await c.fill("#date", day(5));
    await c.locator(`[data-slot="10:00"]`).click();
    await c.fill("#location", "Boulevard");
    await c.fill("#name", `Tim ${RUN}`);
    await c.fill("#phone", "081234567890");
    await c.fill("#email", `tim-${RUN}@uji.fazt.photo`);
    await c.fill("#password", "rahasia88");
    await c.getByRole("button", { name: "Kirim booking" }).click();
    await c.waitForURL(/\/b\/FZ-/);
    const code = c.url().split("/b/")[1];
    const tb = await waitFor(() => sql(`select subject||'|'||body from "EmailLog" where "to"='${ADMIN_EMAIL}' and kind='teamNewBooking' and subject like '%${code}%' limit 1`));
    ok(!!tb, "booking baru → email ke tim/owner");
    ok(tb.includes("phone=6281234567890") && tb.includes("/admin/bookings/"), "email tim berisi link WhatsApp klien + link panel");
  } finally {
    sql(`delete from "Booking" where id='rb${RUN}'`);
    sql(`delete from "Client" where id='rc${RUN}'`);
    sql(`delete from "PhotographerApplication" where email='${email}'`);
    sql(`delete from "User" where email='${email}'`);
  }
  ok(errors.length === 0, `tidak ada error JS ${errors.join(" | ")}`);
  await browser.close();
  console.log("\nSEMUA UJI REKRUTMEN & EMAIL TIM LOLOS");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
