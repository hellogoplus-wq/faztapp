// Syarat Layanan & Kebijakan Privasi untuk klien Fazt Photo.
// Disesuaikan dengan alur di aplikasi (DP, reschedule 1x, galeri H+1, cookie consent).
// Catatan: draf operasional. Sebaiknya ditinjau konsultan hukum sebelum dipakai luas.
import type { TermsSection } from "./partner-terms";

export const CLIENT_TERMS_VERSION = "1.2";
export const CLIENT_TERMS_DATE = "2026-12-25";
export const CONTACT_EMAIL = "hi@fazt.photo";

export const CLIENT_TERMS_SUMMARY = [
  "DP mengunci jadwal kamu. DP tidak dapat dikembalikan jika kamu membatalkan.",
  "Reschedule bisa 1x per booking (diajukan sebelum sesi, sesuai jadwal yang tersedia).",
  "Waktu sesi dihitung dari jam mulai yang kamu booking. Datang terlambat mengurangi durasi sesi.",
  "Galeri foto hasil edit siap di link online keesokan hari (±24 jam setelah sesi selesai). Download resolusi penuh tersedia setelah lunas.",
  "Foto untuk pemakaian pribadi. Fazt hanya menampilkan fotomu di portfolio/promosi dengan izinmu.",
];

export const CLIENT_TERMS: TermsSection[] = [
  {
    title: "1. Tentang layanan",
    items: [
      "Fazt Photo (“Fazt”) menyediakan jasa fotografi (wisuda, keluarga, couple, personal, dan lainnya) yang dipesan melalui website fazt.photo dan dikerjakan oleh fotografer mitra Fazt.",
      "Dengan membuat booking atau akun, kamu (“Klien”) menyetujui Syarat Layanan ini dan Kebijakan Privasi Fazt.",
    ],
  },
  {
    title: "2. Booking & pembayaran",
    items: [
      "Harga paket, add-on, pajak (bila ada), dan total tagihan tampil di halaman booking dan invoice sebelum kamu membayar.",
      "Jadwal baru terkunci setelah DP diterima dan dikonfirmasi tim Fazt. Sebelum DP masuk, jadwal dapat diambil klien lain.",
      "Pembayaran dilakukan sesuai instruksi di halaman booking. Unggah bukti transfer di halaman booking agar dapat dicek tim.",
      "Sisa tagihan (pelunasan) dibayarkan paling lambat H-7 sebelum jadwal sesi. Untuk booking yang dibuat kurang dari 7 hari sebelum sesi, pelunasan dibayarkan sebelum sesi dimulai. Tagihan & link pembayaran online dikirim otomatis, kecuali disepakati lain.",
      "Kupon, diskon ulang tahun, kode ajak teman, dan kredit berlaku sesuai ketentuan masing-masing, tidak dapat diuangkan, dan dapat dibatalkan bila disalahgunakan.",
    ],
  },
  {
    title: "3. Reschedule & pembatalan oleh Klien",
    items: [
      "Reschedule dapat diajukan 1 (satu) kali per booking melalui halaman booking sebelum sesi dimulai, dengan alasan, dan berlaku setelah disetujui tim sesuai ketersediaan jadwal.",
      "Klien dapat membatalkan booking sebelum sesi melalui halaman booking. DP yang sudah dibayar tidak dapat dikembalikan karena jadwal fotografer telah dikunci untukmu.",
      "Pembayaran di atas nilai DP (bila ada) dikembalikan setelah dikurangi DP, kecuali pembatalan dilakukan setelah sesi dimulai.",
      "Keterlambatan Klien mengurangi durasi sesi (lihat poin 5). Tambahan waktu dapat dibeli bila fotografer tersedia.",
    ],
  },
  {
    title: "4. Pembatalan atau perubahan oleh Fazt",
    items: [
      "Bila fotografer berhalangan, Fazt akan mencarikan fotografer pengganti dengan standar yang sama.",
      "Bila sesi tidak dapat dilaksanakan karena kendala dari pihak Fazt, Klien dapat memilih jadwal ulang tanpa biaya atau pengembalian penuh pembayaran.",
      "Untuk sesi outdoor, cuaca buruk yang membahayakan atau keadaan kahar (bencana, kerusuhan, larangan pemerintah) menjadi alasan jadwal ulang tanpa biaya yang disepakati bersama.",
    ],
  },
  {
    title: "5. Saat sesi",
    items: [
      "Tunjukkan QR check-in di halaman booking kepada fotografer saat sesi dimulai.",
      "Waktu sesi dihitung dari jam mulai yang dibooking, bukan dari waktu check-in. Bila Klien terlambat, sistem otomatis mencatat waktu check-in dan menghitung keterlambatannya; sisa durasi sesi berkurang dan sesi tetap berakhir pada jam mulai + durasi paket (+ tambahan waktu yang dibeli).",
      "Bila Klien check-in lebih awal dan sesi langsung dimulai, waktu dihitung sejak check-in. Bila keterlambatan disebabkan oleh fotografer, waktu sesi dihitung sejak check-in sehingga Klien tetap mendapat durasi penuh.",
      "Biaya masuk, izin, atau sewa lokasi (bila ada) ditanggung Klien, kecuali tercantum dalam paket.",
      "Fotografer berhak menghentikan sesi bila terjadi pelecehan, kekerasan, atau situasi yang membahayakan keselamatan.",
      "Pembayaran tambahan hanya melalui sistem / admin Fazt. Jangan membayar langsung ke fotografer.",
    ],
  },
  {
    title: "6. Hasil foto & galeri",
    items: [
      "Foto hasil edit dengan gaya warna Fazt diserahkan melalui link galeri online, umumnya keesokan hari (±24 jam setelah sesi selesai). Kami akan mengabari bila ada kendala.",
      "Galeri dapat dilihat sebelum pelunasan dalam bentuk pratinjau ber-watermark. Download foto resolusi penuh (per foto maupun semua) tersedia setelah seluruh tagihan lunas.",
      "Jumlah foto mengikuti paket. File mentah (RAW) dan foto yang tidak terpilih tidak diserahkan, kecuali tercantum dalam paket / add-on.",
      "Galeri dapat diakses melalui akunmu sekurang-kurangnya 12 bulan. Simpan / download foto kamu untuk cadangan pribadi.",
      "Permintaan penyesuaian edit yang wajar dapat disampaikan melalui WhatsApp admin dalam 7 hari setelah galeri terbit.",
    ],
  },
  {
    title: "7. Hak penggunaan foto",
    items: [
      "Klien boleh memakai, mencetak, dan membagikan fotonya untuk keperluan pribadi dan non-komersial. Pemakaian komersial (iklan, produk, endorse) memerlukan izin tertulis Fazt.",
      "Saat membagikan di media sosial, kami senang bila kamu menandai @fazt.photo (tidak wajib).",
      "Fazt hanya menampilkan foto Klien di portfolio, website, media sosial, atau iklan bila Klien memberikan izin. Izin dapat ditarik kapan saja dan foto akan diturunkan dari kanal Fazt dalam waktu wajar.",
    ],
  },
  {
    title: "8. Akun & keamanan",
    items: [
      "Klien bertanggung jawab menjaga kerahasiaan password akun. Gunakan fitur Lupa password (kode OTP) bila lupa.",
      "Data yang diberikan saat booking harus benar dan dapat dihubungi (nomor WhatsApp & email aktif).",
      "Klien dapat meminta penghapusan akun kapan saja (lihat Kebijakan Privasi).",
    ],
  },
  {
    title: "9. Review",
    items: [
      "Review harus jujur dan sopan. Fazt dapat menyembunyikan review yang mengandung SARA, ujaran kebencian, data pribadi orang lain, atau promosi pihak lain.",
      "Review yang ditampilkan di website hanya memuat nama depan / inisial Klien.",
    ],
  },
  {
    title: "10. Batas tanggung jawab",
    items: [
      "Tanggung jawab Fazt atas suatu booking terbatas pada nilai yang telah dibayarkan Klien untuk booking tersebut.",
      "Fazt tidak bertanggung jawab atas kehilangan atau kerusakan barang pribadi Klien selama sesi.",
      "Bila terjadi kegagalan teknis yang menyebabkan foto tidak dapat diserahkan, Fazt menawarkan sesi ulang tanpa biaya atau pengembalian pembayaran.",
    ],
  },
  {
    title: "11. Perubahan & hukum yang berlaku",
    items: [
      "Fazt dapat memperbarui Syarat Layanan ini. Versi yang berlaku adalah versi saat booking dibuat.",
      "Syarat ini tunduk pada hukum Republik Indonesia. Perselisihan diselesaikan secara musyawarah terlebih dahulu; bila tidak tercapai, melalui Pengadilan Negeri Manado, tanpa mengurangi hak Klien sebagai konsumen menurut UU No. 8 Tahun 1999 tentang Perlindungan Konsumen.",
      `Pertanyaan atau keluhan: WhatsApp admin di halaman kota, atau email ${CONTACT_EMAIL}.`,
    ],
  },
];

export const PRIVACY_SUMMARY = [
  "Kami hanya mengumpulkan data yang dibutuhkan untuk booking, sesi foto, pembayaran, dan galeri.",
  "Kami tidak menjual data pribadimu.",
  "Pixel iklan & analitik hanya aktif bila kamu menyetujui cookie.",
  "Kamu bisa minta salinan, perbaikan, atau penghapusan datamu kapan saja.",
];

export const PRIVACY: TermsSection[] = [
  {
    title: "1. Siapa kami",
    items: [
      "Kebijakan ini menjelaskan bagaimana Fazt Photo (“Fazt”, “kami”) memproses data pribadi pengunjung website, klien, dan calon mitra, sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).",
      `Kontak pelindungan data: ${CONTACT_EMAIL}.`,
    ],
  },
  {
    title: "2. Data yang kami kumpulkan",
    items: [
      "Identitas & kontak: nama, nomor WhatsApp, email, tanggal lahir (opsional, untuk ucapan & kupon ulang tahun), foto profil (opsional).",
      "Data booking: kota, paket, add-on, tanggal & jam, lokasi sesi, catatan, riwayat reschedule / pembatalan, review.",
      "Data pembayaran: nominal, bank, nama & nomor rekening pengirim, dan gambar bukti transfer. Kami tidak menyimpan data kartu atau PIN.",
      "Foto hasil sesi dan file pendukungnya.",
      "Data teknis: alamat IP, jenis perangkat & browser, halaman yang dikunjungi, sumber kunjungan (mis. kode iklan / UTM), dan cookie.",
      "Lokasi: hanya dipakai di perangkatmu untuk menampilkan kota terdekat saat kamu menekan tombol “Kota terdekat”; kami tidak menyimpan koordinat GPS-mu.",
    ],
  },
  {
    title: "3. Untuk apa data dipakai",
    items: [
      "Memproses booking, menjadwalkan fotografer, check-in sesi, membuat & mengirim galeri (dasar: pelaksanaan perjanjian).",
      "Memverifikasi pembayaran, membuat invoice, dan memenuhi kewajiban pencatatan keuangan & pajak (dasar: kewajiban hukum).",
      "Mengirim notifikasi penting: konfirmasi booking, pembayaran, perubahan jadwal, galeri siap, kode OTP.",
      "Program loyalti (kupon review, ulang tahun, ajak teman) dan, bila kamu setuju, info promo.",
      "Mengukur & meningkatkan efektivitas iklan dan website melalui pixel / analitik, hanya setelah kamu menyetujui cookie (dasar: persetujuan).",
      "Mencegah penipuan dan penyalahgunaan, serta menjaga keamanan sistem (dasar: kepentingan yang sah).",
    ],
  },
  {
    title: "4. Dengan siapa data dibagikan",
    items: [
      "Fotografer mitra & editor Fazt: hanya data yang diperlukan untuk sesi (nama, nomor WhatsApp, jadwal, lokasi) dan terikat kewajiban kerahasiaan.",
      "Penyedia layanan yang memproses data atas nama kami: server & database, penyimpanan foto awan (mis. Cloudflare R2), layanan pengiriman email (mis. Brevo), dan Google / Meta / TikTok untuk pengukuran iklan bila kamu setuju cookie.",
      "Instansi berwenang bila diwajibkan oleh hukum.",
      "Kami tidak menjual atau menyewakan data pribadimu kepada siapa pun.",
      "Sebagian penyedia layanan dapat menyimpan data di luar Indonesia; kami memilih penyedia dengan standar pelindungan data yang setara atau lebih tinggi.",
    ],
  },
  {
    title: "5. Keamanan",
    items: [
      "Seluruh koneksi website menggunakan HTTPS. Password disimpan dalam bentuk hash, kode OTP berlaku singkat dan disimpan dalam bentuk hash.",
      "Akses tim dibatasi berdasarkan peran dan kota; setiap perubahan penting tercatat di log audit.",
      "Link galeri bersifat rahasia. Jangan bagikan link galeri jika tidak ingin orang lain melihat fotomu.",
      "Bila terjadi kegagalan pelindungan data yang berdampak padamu, kami akan memberi tahu paling lambat 3 x 24 jam sesuai UU PDP.",
    ],
  },
  {
    title: "6. Berapa lama data disimpan",
    items: [
      "Data akun: selama akun aktif, atau sampai kamu meminta penghapusan.",
      "Galeri foto: sekurang-kurangnya 12 bulan setelah terbit, kemudian dapat diarsipkan atau dihapus.",
      "Catatan transaksi & bukti pembayaran: hingga 10 tahun untuk memenuhi kewajiban pembukuan dan perpajakan; setelah akun dihapus, catatan ini disimpan tanpa identitas.",
      "Data calon mitra fotografer yang tidak diterima: hingga 12 bulan, lalu dihapus.",
    ],
  },
  {
    title: "7. Hak kamu",
    items: [
      "Meminta akses dan salinan data pribadimu.",
      "Memperbaiki data yang tidak akurat (sebagian bisa langsung di halaman Akun).",
      "Meminta penghapusan akun & data pribadi. Booking yang sudah dibayar tetap disimpan tanpa identitas untuk keperluan keuangan.",
      "Menarik persetujuan cookie / promo kapan saja, dan menarik izin penggunaan foto untuk portfolio.",
      `Ajukan permintaan melalui ${CONTACT_EMAIL} atau WhatsApp admin; kami menanggapi paling lambat 3 x 24 jam dan menyelesaikannya sesuai ketentuan UU PDP.`,
    ],
  },
  {
    title: "8. Cookie",
    items: [
      "Cookie wajib: menjaga sesi login, keamanan, dan preferensi dasar. Cookie ini selalu aktif.",
      "Cookie analitik & iklan (Meta Pixel, Google Analytics / Ads, TikTok Pixel): hanya aktif setelah kamu menekan setuju pada banner cookie.",
      "Kamu dapat menghapus cookie melalui pengaturan browser; banner persetujuan akan muncul kembali.",
    ],
  },
  {
    title: "9. Anak",
    items: ["Layanan ditujukan untuk pengguna berusia 17 tahun ke atas. Sesi yang melibatkan anak dipesan dan didampingi orang tua / wali yang memberikan persetujuan."],
  },
  {
    title: "10. Perubahan kebijakan",
    items: ["Kami dapat memperbarui kebijakan ini. Perubahan penting akan diberitahukan melalui website atau email. Tanggal versi tercantum di bagian atas halaman."],
  },
];
