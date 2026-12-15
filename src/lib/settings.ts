import "server-only";
import { db } from "./db";

// Pengaturan yang bisa diubah Owner dari panel (menu Loyalti & Keuangan). Nilai di sini = default.
export const DEFAULTS = {
  loyalty: {
    reviewCouponEnabled: true,
    reviewCouponPercent: 10,
    reviewCouponDays: 180,
    referralEnabled: true,
    referralFriendPercent: 10, // diskon teman di booking pertama
    referralRewardAmount: 50_000, // kredit (kupon Rp) untuk pemilik kode
    referralRewardDays: 365,
  },
  marketing: {
    metaPixelId: "",
    ga4Id: "", // G-XXXXXXX
    googleAdsId: "", // AW-XXXXXXX
    googleAdsLeadLabel: "",
    googleAdsPurchaseLabel: "",
    tiktokPixelId: "",
    requireConsent: true, // pixel baru aktif setelah pengunjung setuju (UU PDP)
  },
  email: {
    bookingCreated: true,
    paymentReceived: true,
    proofRejected: true,
    rescheduleApproved: true,
    rescheduleRejected: true,
    galleryReady: true,
    cancelled: true,
    referralReward: true,
    photographerAsk: true,
    balanceRequest: true,
    balanceDue: true,
  },
  // Kurs untuk kota luar negeri: harga tampil dalam mata uang kota, klien membayar Rupiah = harga × kurs.
  fx: {
    USD: 16_500, // asumsi awal, ubah di Harga & Pajak
  },
  // Pembayaran online (Sakurupiah). Kredensial di environment; di sini hanya aturan bisnis.
  payments: {
    onlineEnabled: true,
    customerPaysFee: false, // true = biaya channel (QRIS/VA) dibebankan ke klien
    expiredHours: 24, // batas waktu bayar invoice
    methods: "", // kode channel yang ditampilkan, pisah koma (kosong = semua yang aktif)
    balanceDays: 7, // pelunasan paling lambat H-N sebelum sesi
    balanceNoticeDays: 3, // tagihan otomatis dikirim N hari sebelum tenggat; di jam tenggat dikirim pengingat kedua
  },
  // Aturan mitra fotografer (dipakai di Syarat & Ketentuan + pengingat upload).
  partner: {
    termsVersion: "1.0",
    termsDate: "2026-12-01",
    uploadHours: 3, // file foto wajib diserahkan maks. N jam setelah sesi selesai
    cancelNoticeHours: 48, // pembatalan sesi oleh fotografer minimal N jam sebelumnya
    payoutDays: 2, // pencairan diproses maks. N hari kerja
  },
  // Email ke tim (bukan klien). recipients kosong = semua Owner aktif.
  team: {
    recipients: "",
    newBooking: true,
    newApplication: true,
  },
  finance: {
    commissionType: "PERCENT" as "PERCENT" | "FLAT",
    commissionValue: 40, // 40% dari nilai sesi tanpa pajak (asumsi awal, ubah di panel)
  },
};

export type Loyalty = typeof DEFAULTS.loyalty;
export type Finance = typeof DEFAULTS.finance;
export type Partner = typeof DEFAULTS.partner;

export async function getSetting<K extends keyof typeof DEFAULTS>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const row = await db.appSetting.findUnique({ where: { key } });
  return { ...DEFAULTS[key], ...((row?.value as object) ?? {}) };
}

export async function saveSetting<K extends keyof typeof DEFAULTS>(key: K, value: (typeof DEFAULTS)[K]) {
  await db.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}
