import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { liveState } from "@/lib/session";
import { fmtDateTime } from "@/lib/util";
import { StaffSession } from "@/components/session/StaffSession";
import { finishSessionAction } from "../../../actions";

export default async function SessionPage({ params }: { params: { id: string } }) {
  const b = await db.booking.findUnique({
    where: { id: params.id },
    include: { client: true, city: true, package: { include: { service: true } }, checkedInBy: true },
  });
  if (!b) notFound();
  await requirePagePerm("gallery.manage", b.cityId);
  const live = await liveState(b.code);
  if (!live) notFound();

  return (
    <div className="stack" style={{ maxWidth: 560 }}>
      <p><Link href={`/admin/bookings/${b.id}`}>← Detail booking</Link></p>
      <h1 style={{ margin: 0 }}>{b.client.name}</h1>
      <p className="muted" style={{ margin: 0 }}>
        {b.package.service.name} · {b.package.name} · 📍 {b.location}
        <br />
        Jadwal {fmtDateTime(b.startAt, b.city.timezone)}
        {b.checkedInBy && ` · check-in oleh ${b.checkedInBy.name}`}
      </p>
      {b.checkedInAt ? (
        <StaffSession initial={live} clientName={b.client.name} finishAction={finishSessionAction.bind(null, b.id)} />
      ) : (
        <div className="alert info">Belum check-in. Scan QR di halaman booking klien dengan kamera HP.</div>
      )}
    </div>
  );
}
