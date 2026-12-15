import { fmtDateTime } from "./util";

const app = () => process.env.APP_URL ?? "";

/** WA dari admin ke fotografer: perkenalan Fazt + link panduan kerja. */
export function photographerIntroText(p: { name: string }) {
  const first = p.name.split(" ")[0];
  return [
    `Halo ${first}, selamat bergabung sebagai mitra fotografer Fazt Photo! 📸`,
    ``,
    `Fazt adalah layanan foto sesi singkat dengan alur serba online: klien booking & bayar di web, fotografer memotret, tim editor Fazt mengedit, dan galeri dikirim ke klien. Kamu cukup fokus memotret.`,
    ``,
    `Alur kerja singkat:`,
    `1. Terima/tolak tawaran sesi di portal maks. 12 jam`,
    `2. H-3 perkenalan ke klien, H-1 konfirmasi jam & lokasi`,
    `3. Hari-H datang 15 menit lebih awal, scan QR check-in klien`,
    `4. Upload semua file RAW/JPG maks. 3 jam setelah sesi`,
    `5. Penagihan klien ditangani admin, jangan terima uang dari klien`,
    ``,
    `Panduan lengkap (PDF, login dulu dengan akun portal):`,
    `${app()}/fotografer/panduan`,
    ``,
    `Portal fotografer: ${app()}/fotografer`,
    `Silakan baca & setujui S&K Mitra di portal sebelum menerima sesi. Kalau ada pertanyaan, balas pesan ini ya. Terima kasih! 🙏`,
  ].join("\n");
}

type Brief = {
  id: string;
  code: string;
  startAt: Date;
  location: string;
  notes: string | null;
  client: { name: string; phone: string };
  city: { name: string; timezone: string };
  package: { name: string; durationMin: number; service: { name: string } };
  items: { kind: string; name: string }[];
  photographer: { name: string } | null;
};

/** WA dari admin ke fotografer: detail klien yang sudah booking. */
export function bookingBriefText(b: Brief) {
  const addons = b.items.filter((i) => i.kind === "ADDON").map((i) => i.name);
  return [
    `Halo ${b.photographer?.name.split(" ")[0] ?? ""}, ada sesi baru untuk kamu 📸`,
    ``,
    `*${b.package.service.name} · ${b.package.name}* (${b.package.durationMin} menit)`,
    `Jadwal: ${fmtDateTime(b.startAt, b.city.timezone)}`,
    `Lokasi: ${b.location} (${b.city.name})`,
    `Klien: ${b.client.name} · ${b.client.phone}`,
    ...(addons.length ? [`Add-on: ${addons.join(", ")}`] : []),
    ...(b.notes ? [`Catatan klien: ${b.notes}`] : []),
    `Kode booking: ${b.code}`,
    ``,
    `Detail & check-in: ${app()}/fotografer/sesi/${b.id}`,
    ``,
    `Pengingat: H-3 perkenalan ke klien, H-1 konfirmasi jam & titik temu, datang 15 menit lebih awal dan scan QR check-in. Urusan pembayaran klien ditangani admin.`,
    `Data klien bersifat rahasia, hanya untuk keperluan sesi ini ya. Terima kasih! 🙏`,
  ].join("\n");
}
