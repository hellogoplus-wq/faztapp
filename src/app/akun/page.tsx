import Link from "next/link";
import { CalendarDays, LogOut, MapPin, QrCode } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/components/action-form";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { db } from "@/lib/db";
import { requireClient } from "@/lib/client-auth";
import { STATUS_LABEL } from "@/lib/status";
import { fmtDateTime } from "@/lib/util";
import { changeClientPassword, clientLogoutAction } from "./actions";
import { GalleryFolders, type FolderData } from "./folders";

export const dynamic = "force-dynamic";
export const metadata = { title: "Akun saya", robots: { index: false } };

export default async function ClientHome() {
  const me = await requireClient();
  const bookings = await db.booking.findMany({
    where: { clientId: me.id, status: { not: "CANCELLED" } },
    orderBy: { startAt: "desc" },
    include: {
      city: true,
      package: { include: { service: true } },
      gallery: { include: { photos: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }], take: 4 }, _count: { select: { photos: true } } } },
    },
  });
  const published = bookings.filter((b) => (b.status === "PUBLISHED" || b.status === "COMPLETED") && b.gallery);
  const upcoming = bookings.filter((b) => !published.includes(b)).reverse();

  const folders: FolderData[] = published.map((b) => {
    const g = b.gallery!;
    const first = g.photos[0];
    return {
      bookingId: b.id,
      token: g.token,
      label: b.package.service.name,
      date: b.startAt.toLocaleDateString("id-ID", { timeZone: b.city.timezone, day: "numeric", month: "short", year: "numeric" }),
      count: g._count.photos,
      cover: first ? `/api/g/${g.token}/p/${first.id}/web` : null,
      photos: g.photos.map((p) => ({ id: p.id, name: p.filename.replace(/\.\w+$/, "") })),
      consent: b.portfolioConsent,
    };
  });

  return (
    <div className="bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-16 px-4 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Halo,</p>
            <h1 className="text-5xl">{me.name}</h1>
          </div>
          <form action={clientLogoutAction}>
            <Button variant="outline" size="lg" className="rounded-full">
              <LogOut /> Keluar
            </Button>
          </form>
        </div>

        {upcoming.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-3xl">Sesi kamu</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {upcoming.map((b) => (
                <Link
                  key={b.id}
                  href={`/b/${b.code}`}
                  data-testid="upcoming-session"
                  className="group flex flex-col gap-4 rounded-2xl border p-5 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{b.package.service.name} · {b.package.name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <CalendarDays className="size-4" /> {fmtDateTime(b.startAt, b.city.timezone)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin className="size-4" /> {b.location}
                      </p>
                    </div>
                    <Badge variant={b.status === "PENDING_DP" ? "outline" : "secondary"}>{STATUS_LABEL[b.status]}</Badge>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                    <QrCode className="size-4" />
                    {b.status === "CONFIRMED" ? "Buka QR check-in & detail" : "Lihat detail & pembayaran"}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-6">
          <div>
            <h2 className="text-3xl">Galeri kamu</h2>
            <p className="mt-1 text-sm text-muted-foreground">Setiap sesi tersimpan di folder sendiri. Klik folder untuk mengintip, buka galeri untuk download.</p>
          </div>
          {folders.length ? (
            <GalleryFolders folders={folders} />
          ) : (
            <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              Belum ada galeri. Foto akan muncul di sini paling lambat 24 jam setelah sesi selesai.
            </div>
          )}
        </section>

        <section className="max-w-md space-y-4">
          <h2 className="text-2xl">Ganti password</h2>
          <ActionForm action={changeClientPassword} submitLabel="Ganti password" submitVariant="outline">
            <div className="space-y-1.5">
              <Label htmlFor="current">Password lama</Label>
              <Input id="current" name="current" type="password" autoComplete="current-password" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="next">Password baru (min. 8)</Label>
              <Input id="next" name="next" type="password" autoComplete="new-password" minLength={8} required />
            </div>
          </ActionForm>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
