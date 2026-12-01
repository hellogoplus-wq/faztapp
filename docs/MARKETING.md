# SEO, AI agent & marketing

## Yang sudah otomatis (tanpa setting)
- **sitemap.xml** & **robots.txt**: halaman publik (beranda, kota, portfolio, promo, FAQ) dirayapi; area pribadi (akun, booking, galeri, panel) ditutup.
- **Judul & deskripsi per halaman**, canonical URL, OpenGraph/Twitter card. Gambar share otomatis 1200×630 untuk beranda & tiap kota (`/kota/<slug>/opengraph-image`).
- **Data terstruktur (schema.org)**: Organization, WebSite, ProfessionalService per kota (geo GPS, harga, katalog paket + link booking), FAQPage, Breadcrumb.
- **AI agent** (ChatGPT, Claude, Perplexity, Gemini): crawler AI diizinkan di robots.txt; `/llms.txt` (ringkasan), `/llms-full.txt` (pricelist & FAQ lengkap), `/api/public/catalog` (JSON). Link booking bisa diisi otomatis: `/kota/manado/booking?paket=<id>&tanggal=2026-12-20&jam=16:00`.
- **Atribusi**: setiap booking menyimpan sumber kunjungan (UTM, klik iklan fbclid/gclid/ttclid, referrer, kode teman). Laporan di **Panel → Marketing**.

## Yang perlu kamu isi

### 1. Google Search Console (SEO)
1. search.google.com/search-console → Add property → **URL prefix** `https://fazt.photo`.
2. Pilih verifikasi **HTML tag**, salin isi `content="..."`.
3. Coolify env: `GOOGLE_SITE_VERIFICATION=<kode>` → Redeploy → klik Verify.
4. Menu **Sitemaps** → submit `sitemap.xml`.
5. (Opsional) Bing Webmaster: `BING_SITE_VERIFICATION=<kode>`.
6. **Google Business Profile** untuk tiap kota (paling berpengaruh untuk pencarian "fotografer manado" di Maps): isi website = `https://fazt.photo/kota/manado`.

### 2. Meta (Instagram & Facebook Ads)
1. Events Manager → Data sources → buat **Pixel** → salin **Pixel ID** → Panel → Marketing → isi Meta Pixel ID.
2. Settings pixel → **Conversions API** → *Generate access token* → Coolify env `META_CAPI_TOKEN=<token>` (centang Is Secret) → Redeploy.
3. Uji: Events Manager → Test events → salin kode → env `META_TEST_EVENT_CODE=<kode>` sementara (hapus setelah uji).
4. Saat membuat iklan: tujuan **Sales/Leads**, event konversi **Purchase** (DP masuk) atau **Lead** (booking dibuat). Verifikasi domain `fazt.photo` di Business Settings.

### 3. Google Analytics 4 & Google Ads
1. GA4 → Admin → Data streams → Web → salin **Measurement ID** (G-XXXX) → Panel → Marketing.
2. Data stream → **Measurement Protocol API secrets** → buat → env `GA4_API_SECRET=<secret>`.
3. GA4 → Admin → Events → tandai `purchase` dan `generate_lead` sebagai **Key event**.
4. Google Ads → Tools → Conversions → **Import → Google Analytics 4** → pilih `purchase` (utama) & `generate_lead`. Isi **Google Ads ID** (AW-XXXX) & label konversi Lead di Panel → Marketing bila memakai tag Ads langsung.

### 4. TikTok Ads
Events Manager → Web → buat Pixel → salin Pixel ID → Panel → Marketing.

## Link kampanye
Panel → Marketing → **Link kampanye (UTM)**: pilih halaman, saluran (Instagram Ads, TikTok, broadcast WA, QR brosur, influencer), nama kampanye → salin. Semua booking dari link itu tercatat di **Sumber booking** (booking, bayar DP, konversi, nilai) → bandingkan dengan biaya iklan untuk ROAS.

## Privasi
Pixel baru aktif setelah pengunjung klik **Setuju** di banner cookie (bisa dimatikan di Panel → Marketing, tidak disarankan). Event server hanya dikirim untuk pengunjung yang setuju; email & nomor HP dikirim dalam bentuk hash SHA-256 (standar Meta/Google). Halaman akun, galeri, dan panel tidak memuat pixel.
