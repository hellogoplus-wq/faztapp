# Pembayaran online (Sakurupiah)

Klien bisa membayar DP / pelunasan langsung dari halaman booking (`/b/<kode>`) memakai QRIS, Virtual Account,
e-wallet (DANA, ShopeePay, GoPay) atau gerai retail. Pembayaran yang berhasil **otomatis tercatat**, booking
terkonfirmasi, email "Pembayaran diterima" terkirim, dan fotografer diminta konfirmasi, tanpa admin mengecek mutasi.
Transfer manual + upload bukti tetap tersedia sebagai alternatif.

## Environment (Coolify)

```
SAKURUPIAH_API_ID=ID-xxxxxxxxxx        # API ID merchant (menu merchant Sakurupiah)
SAKURUPIAH_API_KEY=...                 # API Key merchant, centang "Is Literal"
# opsional: SAKURUPIAH_MODE=sandbox    # otomatis sandbox bila API ID diawali SANBOX-
```

`APP_URL` harus berisi domain publik (mis. `https://fazt.photo`) karena dipakai untuk `callback_url` dan `return_url`.

## Di dashboard Sakurupiah

- **URL callback**: `https://fazt.photo/api/payments/sakurupiah/callback` (juga dikirim otomatis di setiap invoice).
- **Validasi IP** (production, opsional): bila diaktifkan, daftarkan IP publik server (VPS Coolify).

## Cara kerja

1. Klien memilih *Bayar DP* / *Bayar lunas* lalu channel → server membuat invoice (`create.php`)
   dengan signature `HMAC-SHA256(api_id + method + merchant_ref + amount, api_key)`.
2. Klien melihat QRIS / nomor VA / tombol lanjut ke e-wallet. Halaman memperbarui status otomatis.
3. Sakurupiah memanggil callback (`X-Callback-Signature` = HMAC-SHA256 body JSON dengan API key).
   Callback palsu ditolak (401); callback ganda aman (pembayaran dicatat sekali).
4. Cadangan bila callback tidak sampai: halaman booking dan tombol **Saya sudah bayar** mengecek
   `status-transaction.php`.

## Panel admin

**Pengaturan → Pembayaran online**: status koneksi & mode, saldo merchant, daftar channel, aturan
(tampilkan/sembunyikan, biaya ditanggung klien atau Fazt, batas waktu bayar, pilihan channel), dan transaksi terbaru.
Detail booking menampilkan riwayat invoice online.

## Uji lokal

```
node e2e/sakurupiah-mock.js 4777 &
SAKURUPIAH_API_ID=ID-TEST SAKURUPIAH_API_KEY=kunci-uji SAKURUPIAH_BASE_URL=http://localhost:4777 EMAIL_TRANSPORT=log npm start
BASE_URL=http://localhost:3000 node e2e/payment.js
```
