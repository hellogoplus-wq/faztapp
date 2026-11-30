import { redirect } from "next/navigation";
import { CalendarDays, MapPin, Play } from "lucide-react";
import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { CONFIRM_GRACE_SECONDS, verifyCheckin } from "@/lib/checkin";
import { fmtDateTime } from "@/lib/util";
import { ActionForm } from "@/components/action-form";
import { AuthCard } from "@/components/site/auth-card";
import { checkInAction } from "@/app/admin/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in sesi", robots: { index: false } };

// Dibuka fotografer setelah scan QR di HP klien (scanner di aplikasi atau kamera HP biasa).
export default async function CheckinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await currentUser();
  if (!user) redirect(`/admin/login?next=${encodeURIComponent(`/checkin/${token}`)}`);

  const v = verifyCheckin(token, Date.now(), process.env.SESSION_SECRET ?? "", CONFIRM_GRACE_SECONDS);
  const b = v.ok
    ? await db.booking.findUnique({ where: { id: v.bookingId }, include: { client: true, city: true, package: { include: { service: true } } } })
    : null;
  if (b?.checkedInAt) redirect(`/fotografer/sesi/${b.id}`);

  let problem: string | null = null;
  if (!v.ok) problem = v.reason === "expired" ? "QR sudah kedaluwarsa. Minta klien refresh halaman, lalu scan ulang." : "QR tidak valid.";
  else if (!b) problem = "Booking tidak ditemukan.";
  else if (!userCan(user, "gallery.manage", b.cityId)) problem = "Akun kamu tidak bisa check-in sesi di kota ini.";
  else if (b.status !== "CONFIRMED") problem = "Booking ini belum terkonfirmasi (DP belum masuk) atau sudah selesai.";

  return (
    <AuthCard title="Check-in sesi">
      {problem || !b ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{problem}</p>
      ) : (
        <div className="space-y-5">
          <div>
            <p className="font-display text-3xl">{b.client.name}</p>
            <p className="text-sm text-muted-foreground">{b.package.service.name} · {b.package.name}</p>
            <p className="mt-3 flex items-center gap-2 text-sm"><CalendarDays className="size-4 text-muted-foreground" /> {fmtDateTime(b.startAt, b.city.timezone)}</p>
            <p className="flex items-center gap-2 text-sm"><MapPin className="size-4 text-muted-foreground" /> {b.location}</p>
          </div>
          <ActionForm
            action={checkInAction}
            submitLabel={<><Play /> Mulai sesi sekarang</>}
            submitClassName="h-12 w-full rounded-full text-base"
          >
            <input type="hidden" name="token" value={token} />
            <p className="text-xs text-muted-foreground">Waktu sesi ({b.package.durationMin} menit) dihitung mulai saat tombol ini ditekan.</p>
          </ActionForm>
        </div>
      )}
    </AuthCard>
  );
}
