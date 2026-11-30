// Daftar izin. Role dibuat dari kombinasi izin ini di panel Owner.

/** Panjang minimal password untuk semua akun (tim dan klien). */
export const PASSWORD_MIN = 8;

export const PERMISSIONS = {
  "catalog.manage": "Kelola layanan, paket, add-on",
  "pricing.manage": "Kelola harga & pajak per kota",
  "cities.manage": "Kelola kota",
  "bookings.view": "Lihat booking",
  "bookings.manage": "Buat/ubah status booking",
  "payments.manage": "Catat pembayaran (DP, pelunasan, refund)",
  "payments.delete": "Hapus pembayaran yang salah input",
  "records.delete": "Hapus booking, galeri & user (khusus Owner)",
  "coupons.manage": "Kelola kupon diskon",
  "portfolio.manage": "Kelola portfolio",
  "content.manage": "Kelola FAQ & promo",
  "schedule.manage": "Atur kalender & hari libur kota",
  "gallery.manage": "Upload & atur foto galeri",
  "gallery.publish": "Approve & terbitkan galeri",
  "reports.view": "Lihat dashboard & laporan",
  "users.manage": "Kelola user & role",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const DEFAULT_ROLES: { key: string; name: string; permissions: Permission[] }[] = [
  { key: "owner", name: "Owner / Super Admin", permissions: ALL_PERMISSIONS },
  {
    key: "finance",
    name: "Finance",
    permissions: ["bookings.view", "payments.manage", "pricing.manage", "reports.view"],
  },
  {
    key: "editor",
    name: "Editor (PIC approve album)",
    permissions: ["bookings.view", "gallery.manage", "gallery.publish"],
  },
  { key: "purchasing", name: "Purchasing", permissions: ["bookings.view"] },
  { key: "cs", name: "Customer Service", permissions: ["bookings.view", "bookings.manage"] },
  { key: "photographer", name: "Fotografer", permissions: ["bookings.view", "gallery.manage"] },
];

export type Grant = { permissions: string[]; cityId: string | null };

/** Cek izin. cityId undefined = tidak terikat kota tertentu (cukup punya izin di salah satu cakupan). */
export function can(grants: Grant[], perm: Permission, cityId?: string | null): boolean {
  return grants.some(
    (g) =>
      g.permissions.includes(perm) &&
      (g.cityId === null || cityId === undefined || g.cityId === cityId),
  );
}

/** Kota yang boleh diakses untuk izin ini. "all" = semua kota. */
export function citiesFor(grants: Grant[], perm: Permission): "all" | string[] {
  const relevant = grants.filter((g) => g.permissions.includes(perm));
  if (relevant.some((g) => g.cityId === null)) return "all";
  return [...new Set(relevant.map((g) => g.cityId!))];
}
