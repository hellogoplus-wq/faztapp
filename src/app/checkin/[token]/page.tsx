import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { CONFIRM_GRACE_SECONDS, verifyCheckin } from "@/lib/checkin";
import { fmtDateTime } from "@/lib/util";
import { ActionForm } from "@/components/ActionForm";
import { checkInAction } from "@/app/admin/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in sesi", robots: { index: false } };

// Dibuka fotografer setelah scan QR di HP klien (kamera HP biasa sudah cukup).
export default async function CheckinPage({ params }: { params: { token: string } }) {
  const user = await currentUser();
  if (!user) redirect(`/admin/login?next=${encodeURIComponent(`/checkin/${params.token}`)}`);

  const v = verifyCheckin(params.token, Date.now(), process.env.SESSION_SECRET ?? "", CONFIRM_GRACE_SECONDS);
  const b = v.ok
    ? await db.booking.findUnique({
        where: { id: v.bookingId },
        include: { client: true, city: true, package: { include: { service: true } } },
      })
    : null;
  if (b?.checkedInAt) redirect(`/admin/sesi/${b.id}`);

  let problem: string | null = null;
  if (!v.ok) problem = v.reason === "expired" ? "QR sudah kedaluwarsa. Minta klien refresh halaman, lalu scan ulang." : "QR tidak valid.";
  else if (!b) problem = "Booking tidak ditemukan.";
  else if (!userCan(user, "gallery.manage", b.cityId)) problem = "Akun kamu tidak bisa check-in sesi di kota ini.";
  else if (b.status !== "CONFIRMED") problem = "Booking ini belum terkonfirmasi (DP belum masuk) atau sudah selesai.";

  return (
    <main style={{ minHeight: "100vh", background: "var(--blue)", padding: 16, display: "grid", placeItems: "center" }}>
      <div className="card" style={{ width: "100%", maxWidth: 420 }}>
        <div className="brand" style={{ color: "var(--blue)", marginBottom: 12 }}>
          <img src="/logo.webp" alt="" />
          Check-in sesi
        </div>
        {problem || !b ? (
          <div className="alert error">{problem}</div>
        ) : (
          <>
            <h2 style={{ marginBottom: 4 }}>{b.client.name}</h2>
            <p>
              {b.package.service.name} · {b.package.name}
              <br />
              Jadwal {fmtDateTime(b.startAt, b.city.timezone)}
              <br />
              📍 {b.location}
            </p>
            <ActionForm action={checkInAction} submitLabel="▶ Mulai sesi sekarang" submitClass="btn">
              <input type="hidden" name="token" value={params.token} />
              <p className="muted" style={{ fontSize: 13 }}>
                Waktu sesi ({b.package.durationMin} menit) dihitung mulai saat tombol ini ditekan.
              </p>
            </ActionForm>
          </>
        )}
      </div>
    </main>
  );
}
