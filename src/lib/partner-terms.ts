// Syarat & Ketentuan Mitra Fotografer Fazt Photo (Perjanjian Kemitraan).
// Angka-angka (batas upload, pembatalan, pencairan) diambil dari Pengaturan mitra di panel Owner.
// Catatan: draf operasional. Sebaiknya ditinjau konsultan hukum / pajak sebelum dipakai luas.

export type PartnerRules = { termsVersion: string; termsDate: string; uploadHours: number; cancelNoticeHours: number; payoutDays: number };
export type TermsSection = { title: string; items: string[] };

export const SUMMARY = (r: PartnerRules) => [
  `Upload semua file foto paling lambat ${r.uploadHours} jam setelah sesi selesai, supaya galeri klien jadi besok.`,
  "Sesi yang sudah kamu terima adalah komitmen: datang tepat waktu, scan QR check-in klien.",
  `Batal maksimal ${r.cancelNoticeHours} jam sebelum sesi; no-show adalah pelanggaran berat.`,
  `Komisi tercatat otomatis, bisa ditarik kapan saja, diproses maks. ${r.payoutDays} hari kerja.`,
  "Klien Fazt adalah klien Fazt: tidak boleh ditawari jasa di luar Fazt.",
  "Data & foto klien rahasia (UU PDP). Karya boleh dipakai untuk portfolio dengan kredit @fazt.photo.",
];

export function partnerTerms(r: PartnerRules, commission: string): TermsSection[] {
  return [
    {
      title: "1. Para pihak & sifat kemitraan",
      items: [
        "Perjanjian ini dibuat antara Fazt Photo (“Fazt”) dan fotografer yang menyetujuinya secara elektronik (“Mitra”).",
        "Hubungan Fazt dan Mitra adalah kemitraan independen, bukan hubungan kerja. Tidak ada gaji tetap, jam kerja wajib, atau hubungan atasan–bawahan.",
        "Mitra bebas mengatur jadwal, menerima, atau menolak tawaran sesi melalui portal fotografer.",
        "Mitra boleh menerima pekerjaan fotografi lain di luar Fazt, selama tidak melanggar Bagian 10 (klien Fazt).",
      ],
    },
    {
      title: "2. Jadwal & penerimaan sesi",
      items: [
        "Mitra wajib menjaga kalender di portal tetap akurat (tandai jam yang tidak bisa) agar sistem tidak menugaskan sesi saat Mitra berhalangan.",
        "Tawaran sesi dijawab (terima / tolak) paling lambat 12 jam setelah notifikasi. Jika tidak dijawab, Fazt dapat mengalihkan sesi ke Mitra lain.",
        "Sesi yang sudah diterima adalah komitmen. Pembatalan oleh Mitra wajib dilakukan paling lambat " +
          `${r.cancelNoticeHours} jam sebelum sesi melalui admin Fazt.`,
        "Keadaan darurat (sakit, kecelakaan, duka, bencana) segera dikabarkan ke admin, disertai bukti wajar bila diminta. Mitra membantu mencarikan pengganti bila memungkinkan.",
      ],
    },
    {
      title: "3. Saat sesi berlangsung",
      items: [
        "Tiba di lokasi paling lambat 15 menit sebelum jadwal, berpakaian rapi dan sopan.",
        "Scan QR check-in klien di awal sesi melalui portal sebagai tanda sesi dimulai. Sesi ditutup melalui portal setelah selesai.",
        "Memotret sesuai paket dan add-on yang dibeli klien. Permintaan tambahan (waktu, orang, lokasi) dicatat lewat admin / sistem, bukan dibayar langsung ke Mitra.",
        "Mitra dilarang menerima pembayaran, tip wajib, atau transaksi apa pun langsung dari klien atas sesi Fazt.",
      ],
    },
    {
      title: "4. Penyerahan file foto (wajib & tepat waktu)",
      items: [
        `Seluruh file hasil sesi (RAW dan/atau JPG asli kamera) wajib diserahkan paling lambat ${r.uploadHours} jam setelah sesi selesai, melalui upload di portal atau link Google Drive / penyimpanan lain yang bisa diakses tim Fazt.`,
        "Batas ini ada karena Fazt menjanjikan galeri jadi keesokan hari (H+1). Keterlambatan Mitra langsung memotong waktu editor dan berisiko melanggar janji ke klien.",
        "Serahkan semua frame yang layak (tidak blur / salah exposure berat), bukan hanya pilihan sedikit. Seleksi akhir dan editing dilakukan tim Fazt.",
        "Jika ada kendala (sinyal, baterai, kartu memori), Mitra wajib mengabari admin sebelum batas waktu dan menyerahkan file lewat cara lain secepatnya.",
        "Waktu penyerahan file tercatat otomatis oleh sistem dan menjadi dasar penilaian ketepatan waktu.",
        "Mitra wajib menyimpan cadangan file asli minimal 30 hari setelah galeri klien terbit, lalu menghapusnya. Mitra tidak boleh mengirim file langsung ke klien.",
      ],
    },
    {
      title: "5. Standar kualitas & peralatan",
      items: [
        "Peralatan minimal: kamera yang layak untuk sesi profesional (disarankan mirrorless/DSLR dengan dual slot), lensa sesuai kebutuhan sesi, baterai dan kartu memori cadangan.",
        "Foto tajam di fokus utama, exposure tepat, komposisi rapi, dan jumlah foto memenuhi standar paket.",
        "Peralatan adalah milik dan tanggung jawab Mitra, termasuk kerusakan atau kehilangan. Asuransi peralatan sangat disarankan.",
        "Fazt dapat meninjau hasil yang di bawah standar. Bila sesi harus diulang karena kesalahan Mitra, Mitra wajib melakukan sesi ulang tanpa komisi tambahan.",
      ],
    },
    {
      title: "6. Komisi & pencairan",
      items: [
        `Mitra mendapat komisi per sesi sesuai tarif yang berlaku di portal (saat ini: ${commission}). Tarif khusus per Mitra bisa disepakati dan akan tampil di portal.`,
        "Komisi menjadi hak Mitra setelah galeri klien terbit. Semua sesi, komisi, dan pencairan tercatat di menu Pendapatan sehingga 100% bisa ditracking.",
        `Mitra dapat mengajukan pencairan kapan saja. Pencairan diproses paling lambat ${r.payoutDays} hari kerja ke rekening atas nama Mitra yang terdaftar di profil.`,
        "Kewajiban pajak penghasilan Mitra mengikuti peraturan perpajakan yang berlaku. Bila Fazt wajib memotong pajak, potongan dan bukti potongnya akan diberikan.",
      ],
    },
    {
      title: "7. Keterlambatan, pembatalan & pelanggaran",
      items: [
        "Telat menyerahkan file dari batas waktu: teguran tertulis; jika lebih dari 12 jam dari batas, komisi sesi tersebut dipotong 25%.",
        `Membatalkan sesi kurang dari ${r.cancelNoticeHours} jam sebelum jadwal tanpa alasan darurat: teguran tertulis dan prioritas penugasan diturunkan selama 30 hari.`,
        "Tidak datang (no-show) tanpa kabar: tidak ada komisi untuk sesi tersebut, Mitra dapat dibebani biaya kompensasi klien maksimal sebesar nilai komisi sesi itu, dan akun ditangguhkan sementara.",
        "Tiga pelanggaran dalam 90 hari, atau satu pelanggaran berat (no-show, menawarkan jasa ke klien Fazt, menyebarkan data / foto klien, pelecehan), dapat berujung pada pemutusan kemitraan.",
        "Potongan atau kompensasi diperhitungkan dari komisi Mitra yang belum dicairkan dan dijelaskan secara tertulis.",
      ],
    },
    {
      title: "8. Hak cipta & penggunaan karya",
      items: [
        "Hak cipta atas foto tetap milik Mitra sebagai pencipta (UU No. 28 Tahun 2014 tentang Hak Cipta).",
        "Mitra memberikan kepada Fazt lisensi non-eksklusif, berlaku tanpa batas waktu, tanpa royalti, dan dapat dialihkan kepada klien, untuk mengedit, menyerahkan foto kepada klien, serta memakai foto untuk portfolio, media sosial, website, dan iklan Fazt.",
        "Klien mendapat hak pakai pribadi atas fotonya sesuai ketentuan layanan Fazt.",
        "Mitra boleh memakai foto untuk portfolio pribadi dengan mencantumkan kredit @fazt.photo, tanpa menampilkan data pribadi klien, dan tidak memakai foto yang klien minta untuk tidak dipublikasikan.",
      ],
    },
    {
      title: "9. Kerahasiaan & data pribadi",
      items: [
        "Data klien (nama, nomor, alamat, lokasi, foto) hanya dipakai untuk keperluan sesi dan wajib dijaga kerahasiaannya sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.",
        "Mitra tidak boleh menyimpan kontak klien untuk keperluan lain, menghubungi klien di luar keperluan sesi, atau menyebarkan foto klien tanpa izin.",
        "Informasi internal Fazt (harga khusus, data penjualan, sistem) bersifat rahasia, juga setelah kemitraan berakhir.",
      ],
    },
    {
      title: "10. Klien Fazt",
      items: [
        "Klien yang didapat melalui Fazt adalah klien Fazt. Selama kemitraan dan 12 bulan setelah sesi terakhir dengan klien tersebut, Mitra dilarang menawarkan atau menerima jasa fotografi langsung dari klien itu di luar Fazt.",
        "Jika klien menghubungi Mitra langsung, Mitra wajib mengarahkannya untuk booking melalui Fazt.",
        "Pelanggaran bagian ini adalah pelanggaran berat dan Mitra wajib membayar ganti rugi sebesar nilai paket yang ditawarkan / diterima di luar Fazt.",
      ],
    },
    {
      title: "11. Perilaku, keselamatan & nama baik",
      items: [
        "Bersikap sopan dan profesional, tanpa diskriminasi atau pelecehan dalam bentuk apa pun.",
        "Dilarang bertugas di bawah pengaruh alkohol atau obat terlarang, dan dilarang merokok di dekat klien tanpa izin.",
        "Mengutamakan keselamatan klien dan diri sendiri, termasuk saat memilih lokasi / pose.",
        "Mitra tidak membuat pernyataan atas nama Fazt di media atau media sosial tanpa persetujuan tertulis.",
      ],
    },
    {
      title: "12. Penilaian & prioritas penugasan",
      items: [
        "Penugasan otomatis mempertimbangkan beban kerja, ketepatan waktu penyerahan file, rating klien, dan tingkat penolakan sesi.",
        "Mitra dengan kinerja baik dapat memperoleh prioritas sesi dan tarif komisi khusus.",
      ],
    },
    {
      title: "13. Masa berlaku, perubahan & pengakhiran",
      items: [
        "Perjanjian berlaku sejak Mitra menyetujuinya di portal dan berlaku tanpa batas waktu.",
        "Kedua pihak dapat mengakhiri kemitraan dengan pemberitahuan tertulis 14 hari. Sesi yang sudah diterima tetap wajib diselesaikan.",
        "Fazt dapat mengakhiri kemitraan seketika bila terjadi pelanggaran berat.",
        "Komisi yang sudah menjadi hak Mitra tetap dibayarkan setelah dikurangi kewajiban Mitra (bila ada).",
        "Fazt dapat memperbarui ketentuan ini. Perubahan diberitahukan lewat portal / email dan wajib disetujui ulang sebelum Mitra menerima sesi baru.",
      ],
    },
    {
      title: "14. Hukum & penyelesaian sengketa",
      items: [
        "Perjanjian ini tunduk pada hukum Republik Indonesia.",
        "Perselisihan diselesaikan secara musyawarah dalam 30 hari. Bila tidak tercapai, para pihak sepakat menyelesaikannya melalui Pengadilan Negeri Manado.",
        "Persetujuan elektronik di portal (centang + tombol setuju) sah dan mengikat sesuai UU No. 11 Tahun 2008 jo. UU No. 19 Tahun 2016 tentang ITE dan PP No. 71 Tahun 2019. Sistem mencatat versi, waktu, dan alamat IP persetujuan.",
      ],
    },
  ];
}

export async function loadPartnerTerms() {
  const { getSetting } = await import("./settings");
  const [rules, fin] = await Promise.all([getSetting("partner"), getSetting("finance")]);
  const commission = fin.commissionType === "PERCENT" ? `${fin.commissionValue}% dari nilai sesi (tanpa pajak)` : `Rp${fin.commissionValue.toLocaleString("id-ID")} per sesi`;
  const rated = (await (await import("./db")).db.photographerRate.count()) > 0;
  const commissionText = rated ? `sesuai rate per paket di kota sesi (tercantum di menu Pendapatan); bila paket belum diatur: ${commission}` : commission;
  return { rules, sections: partnerTerms(rules, commissionText), summary: SUMMARY(rules) };
}
