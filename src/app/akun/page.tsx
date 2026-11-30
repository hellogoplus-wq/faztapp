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
import { changeClientPassword, clientLogoutAction, saveClientProfile } from "./actions";
import { AvatarUpload } from "./avatar";
import { clientCoupons, ensureBirthdayCoupon } from "@/lib/coupons";
import { rupiah } from "@/lib/pricing";
import { GalleryFolders, type FolderData } from "./folders";
import { AkunTabs, TabPanel } from "./tabs";
import { InstallPrompt } from "@/components/site/pwa";
import { CopyButton } from "./copy-button";
import { getSetting } from "@/lib/settings";
import { ensureReferralCode } from "@/lib/loyalty";

export const dynamic = "force-dynamic";
export const metadata = { title: "Akun saya", robots: { index: false } };

export default async function ClientHome({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const me = await requireClient();
  await ensureBirthdayCoupon(me.id);
  const [profile, coupons] = await Promise.all([db.client.findUniqueOrThrow({ where: { id: me.id } }), clientCoupons(me.id)]);
  const initials = me.name.replace(/\[.*?\]/g, "").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const bday = profile.birthDate ? profile.birthDate.toISOString().slice(0, 10) : "";
  const bookings = await db.booking.findMany({
    where: { clientId: me.id, status: { not: "CANCELLED" } },
    orderBy: { startAt: "desc" },
    include: {
      city: true,
      package: { include: { service: true } },
      gallery: { include: { photos: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }], take: 4 }, _count: { select: { photos: true } } } },
    },
  });
  const loyalty = await getSetting("loyalty");
  const refCode = loyalty.referralEnabled ? await ensureReferralCode(me.id) : null;
  const referrals = refCode
    ? await db.referral.findMany({ where: { referrerId: me.id }, orderBy: { createdAt: "desc" }, include: { referred: { select: { name: true } } } })
    : [];
  const appUrl = process.env.APP_URL ?? "";
  const shareText = `Aku foto di Fazt Photo, hasilnya cepat & bagus! Pakai kode ${refCode} buat diskon ${loyalty.referralFriendPercent}% di booking pertama kamu: ${appUrl}/?ref=${refCode}`;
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

  const valid = ["sesi", "galeri", "kupon", "teman", "profil"];
  const initialTab = tab && valid.includes(tab) ? tab : upcoming.length ? "sesi" : folders.length ? "galeri" : "sesi";
  return (
    <div className="bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-center gap-4">
            {profile.avatarKey && <img src="/api/akun/avatar" alt="" className="size-16 rounded-full object-cover" />}
            <div>
              <p className="text-sm text-muted-foreground">Halo,</p>
              <h1 className="text-4xl md:text-5xl">{me.name}</h1>
            </div>
          </div>
          <form action={clientLogoutAction}>
            <Button variant="outline" size="lg" className="rounded-full">
              <LogOut /> Keluar
            </Button>
          </form>
        </div>

        <AkunTabs
          initial={initialTab}
          tabs={[
            { value: "sesi", label: "Sesi", count: upcoming.length },
            { value: "galeri", label: "Galeri", count: folders.length },
            { value: "kupon", label: "Kupon", count: coupons.filter((c) => !c.used).length },
            ...(refCode ? [{ value: "teman", label: "Ajak teman" }] : []),
            { value: "profil", label: "Profil" },
          ]}
        >
        <TabPanel value="sesi">
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            Belum ada sesi mendatang. <Link href="/#kota" className="font-medium text-primary hover:underline">Booking sesi baru</Link>
          </div>
        ) : (
          <section className="space-y-4">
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
        </TabPanel>

        <TabPanel value="galeri">
        <section className="space-y-6">
          <div>
            <p className="text-sm text-muted-foreground">Setiap sesi tersimpan di folder sendiri. Klik folder untuk mengintip, buka galeri untuk download.</p>
          </div>
          {folders.length ? (
            <GalleryFolders folders={folders} />
          ) : (
            <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              Belum ada galeri. Foto akan muncul di sini paling lambat 24 jam setelah sesi selesai.
            </div>
          )}
        </section>
        </TabPanel>

        <TabPanel value="kupon">
        <section className="space-y-4">
          {coupons.length === 0 ? (
            <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
              Belum ada kupon. Isi tanggal lahir di profil untuk kupon ulang tahun 🎂, kirim review setelah sesi, atau ajak teman untuk dapat kredit.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="my-coupons">
              {coupons.map((c) => (
                <div key={c.id} className={`relative overflow-hidden rounded-2xl border-2 border-dashed p-5 ${c.used ? "opacity-50" : "border-primary/40 bg-primary/[0.03]"}`}>
                  <p className="text-3xl font-extrabold text-primary">{c.type === "PERCENT" ? `${c.value}%` : rupiah(c.value)}</p>
                  <p className="mt-1 font-semibold">{c.name}</p>
                  <p className="mt-3 font-mono text-sm tracking-wider">{c.code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {c.used ? "Sudah dipakai" : c.validUntil ? `Berlaku sampai ${c.validUntil.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}` : "Tanpa batas waktu"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
        </TabPanel>

        {refCode && (
          <TabPanel value="teman">
            <section className="grid gap-6 lg:grid-cols-[1.2fr_1fr]" data-testid="referral">
              <div className="rounded-3xl bg-brand p-6 text-white md:p-8">
                <p className="text-sm font-semibold tracking-widest text-white/60 uppercase">Ajak teman</p>
                <h2 className="mt-2 text-3xl md:text-4xl">Teman hemat {loyalty.referralFriendPercent}%, kamu dapat {rupiah(loyalty.referralRewardAmount)}</h2>
                <p className="mt-2 text-sm text-white/75">
                  Teman pakai kode kamu di booking pertamanya. Begitu DP teman masuk, kamu otomatis dapat kupon kredit {rupiah(loyalty.referralRewardAmount)} untuk sesi berikutnya.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <span className="rounded-xl bg-white px-4 py-2.5 font-mono text-2xl font-bold tracking-widest text-brand" data-testid="referral-code">{refCode}</span>
                  <CopyButton text={refCode} />
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold hover:bg-white/25"
                  >
                    Bagikan ke WhatsApp
                  </a>
                </div>
              </div>
              <div className="rounded-3xl border p-6">
                <p className="font-semibold">Teman yang sudah booking</p>
                {referrals.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">Belum ada. Bagikan kode kamu ke teman wisuda, keluarga, atau pasangan 💙</p>
                ) : (
                  <ul className="mt-3 divide-y text-sm">
                    {referrals.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                        <span>{r.referred.name.split(" ")[0]}</span>
                        <span className={r.status === "REWARDED" ? "font-medium text-emerald-600" : "text-muted-foreground"}>
                          {r.status === "REWARDED" ? `+${rupiah(loyalty.referralRewardAmount)} kredit` : r.status === "VOID" ? "Batal" : "Menunggu DP"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </TabPanel>
        )}

        <TabPanel value="profil">
        <section className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-3xl">Profil</h2>
            <AvatarUpload hasAvatar={!!profile.avatarKey} initials={initials || "?"} />
            <ActionForm action={saveClientProfile} submitLabel="Simpan profil" submitVariant="outline">
              <div className="space-y-1.5">
                <Label htmlFor="p-name">Nama</Label>
                <Input id="p-name" name="name" defaultValue={profile.name} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-phone">No. WhatsApp</Label>
                <Input id="p-phone" name="phone" type="tel" defaultValue={profile.phone} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-birth">Tanggal lahir</Label>
                <Input id="p-birth" name="birthDate" type="date" defaultValue={bday} disabled={!!bday} />
                <p className="text-xs text-muted-foreground">
                  {bday ? "Tanggal lahir sudah tersimpan. Hubungi admin jika ada yang salah." : "Hanya bisa diisi sekali. Kamu dapat kupon 10% setiap ulang tahun."}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">Email: {profile.email}</p>
            </ActionForm>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl">Ganti password</h2>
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
          </div>
        </section>
        </TabPanel>
        </AkunTabs>
      </main>
      <SiteFooter />
      <InstallPrompt label="Pasang Fazt di HP kamu" hint="Galeri, QR check-in, dan kupon langsung dari layar utama." />
    </div>
  );
}
