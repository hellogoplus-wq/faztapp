# Email (notifikasi klien & OTP lupa password)

Email dikirim lewat **SMTP**. Isi environment variables di Coolify (centang *Is Secret* untuk password), lalu **Redeploy**.

| Variabel | Contoh | Keterangan |
| --- | --- | --- |
| `SMTP_HOST` | `smtp-relay.brevo.com` | Host SMTP penyedia |
| `SMTP_PORT` | `587` | 587 (STARTTLS) atau 465 (SSL) |
| `SMTP_USER` | `halo@fazt.photo` | Username SMTP |
| `SMTP_PASS` | `••••••` | Password / API key SMTP |
| `EMAIL_FROM` | `Fazt Photo <halo@fazt.photo>` | Nama & alamat pengirim |
| `SMTP_SECURE` | `true` | Opsional. Default otomatis: `true` bila port 465 |

Pilihan penyedia (murah/gratis untuk mulai):
- **Brevo** (gratis 300 email/hari): SMTP relay, verifikasi domain `fazt.photo`.
- **Resend** (gratis 3.000/bulan): host `smtp.resend.com`, port 465, user `resend`, pass = API key.
- **Google Workspace / Gmail**: host `smtp.gmail.com`, port 465, password = *App Password* (bukan password login).

Agar email tidak masuk spam: tambahkan record **SPF** dan **DKIM** dari penyedia ke DNS domain, dan pakai alamat `EMAIL_FROM` di domain yang sama.

Setelah aktif, buka **Panel → Email**:
- **Kirim email tes** untuk memastikan berjalan.
- Pilih notifikasi yang dikirim: booking dibuat (invoice + DP), pembayaran diterima, bukti bayar ditolak, reschedule disetujui/ditolak, galeri terbit (+ ajakan review), booking batal, kredit ajak teman.
- **Log email**: cek bila klien bilang tidak menerima (status Terkirim / Gagal + pesan error).

**Lupa password (OTP):** klien di `/lupa-password`, tim di `/admin/lupa-password` (link "Lupa password?" di halaman login). Kode 6 angka, berlaku 10 menit, maks. 5 percobaan, maks. 3 kode per 15 menit. Jawaban selalu sama walau email tidak terdaftar (aman dari tebak-tebakan akun).

Untuk uji/dev tanpa SMTP: `EMAIL_TRANSPORT=log` (email hanya dicatat di log, tidak terkirim). **Jangan dipakai di produksi.**

## Gagal kirim? (lihat Panel → Email → Log & Diagnosa login SMTP)
- **535 5.7.8 authentication failed**: username/password ditolak.
  - `SMTP_USER` harus alamat email **lengkap** (mis. `hi@fazt.photo`), sama dengan alamat di `EMAIL_FROM`.
  - Cocokkan **panjang password** di panel diagnosa dengan password asli. Beda? Password mengandung `$` → di Coolify centang **Is Literal** pada `SMTP_PASS` (tanpa itu, `$abc` dianggap variabel dan terpotong). Jangan apit password dengan tanda kutip.
  - Pastikan bisa login ke webmail Titan dengan password yang sama; reset password mailbox bila ragu.
  - Titan: cek pengaturan mailbox/akses aplikasi pihak ketiga (IMAP/SMTP) aktif; akun Titan dari hosting tertentu perlu diaktifkan dulu di panel hosting.
- **Timeout / connection refused**: coba `SMTP_PORT=587` (STARTTLS) bila 465 diblokir.
- Titan: `SMTP_HOST=smtp.titan.email`, port **465** (SSL) atau **587**.
