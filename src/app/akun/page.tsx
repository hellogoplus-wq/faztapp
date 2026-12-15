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
import { getI18n } from "@/i18n/server";
import { LOCALE_META } from "@/i18n/config";
import { tr } from "@/i18n/content";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("acct.metaTitle"), robots: { index: false } };
}

export default async function ClientHome({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { t, locale, lp: L } = await getI18n();
  const intl = LOCALE_META[locale].intl;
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
  const shareText = t("acct.shareText", { code: refCode ?? "", pct: loyalty.referralFriendPercent, url: `${appUrl}${L("/")}?ref=${refCode}` });
  const published = bookings.filter((b) => (b.status === "PUBLISHED" || b.status === "COMPLETED") && b.gallery);
  const upcoming = bookings.filter((b) => !published.includes(b)).reverse();

  const folders: FolderData[] = published.map((b) => {
    const g = b.gallery!;
    const first = g.photos[0];
    return {
      bookingId: b.id,
      token: g.token,
      label: tr(b.package.service, locale, "name"),
      date: b.startAt.toLocaleDateString(intl, { timeZone: b.city.timezone, day: "numeric", month: "short", year: "numeric" }),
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
              <p className="text-sm text-muted-foreground">{t("acct.hi")}</p>
              <h1 className="text-4xl md:text-5xl">{me.name}</h1>
            </div>
          </div>
          <form action={clientLogoutAction}>
            <Button variant="outline" size="lg" className="rounded-full">
              <LogOut /> {t("acct.logout")}
            </Button>
          </form>
        </div>

        <AkunTabs
          initial={initialTab}
          tabs={[
            { value: "sesi", label: t("acct.tabSessions"), count: upcoming.length },
            { value: "galeri", label: t("acct.tabGalleries"), count: folders.length },
            { value: "kupon", label: t("acct.tabCoupons"), count: coupons.filter((c) => !c.used).length },
            ...(refCode ? [{ value: "teman", label: t("acct.tabFriends") }] : []),
            { value: "profil", label: t("acct.tabProfile") },
          ]}
        >
        <TabPanel value="sesi">
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            {t("acct.noSessions")} <Link href={L("/#kota")} className="font-medium text-primary hover:underline">{t("acct.bookNew")}</Link>
          </div>
        ) : (
          <section className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {upcoming.map((b) => (
                <Link
                  key={b.id}
                  href={L(`/b/${b.code}`)}
                  data-testid="upcoming-session"
                  className="group flex flex-col gap-4 rounded-2xl border p-5 transition-colors hover:border-primary/40 hover:bg-primary/[0.03]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{tr(b.package.service, locale, "name")} · {b.package.name}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <CalendarDays className="size-4" /> {fmtDateTime(b.startAt, b.city.timezone, intl)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin className="size-4" /> {b.location}
                      </p>
                    </div>
                    <Badge variant={b.status === "PENDING_DP" ? "outline" : "secondary"}>{t(`status.${b.status}`)}</Badge>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                    <QrCode className="size-4" />
                    {b.status === "CONFIRMED" ? t("acct.openQr") : t("acct.seeDetail")}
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
            <p className="text-sm text-muted-foreground">{t("acct.foldersHint")}</p>
          </div>
          {folders.length ? (
            <GalleryFolders folders={folders} />
          ) : (
            <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              {t("acct.noGalleries")}
            </div>
          )}
        </section>
        </TabPanel>

        <TabPanel value="kupon">
        <section className="space-y-4">
          {coupons.length === 0 ? (
            <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">
              {t("acct.noCoupons")}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="my-coupons">
              {coupons.map((c) => (
                <div key={c.id} className={`relative overflow-hidden rounded-2xl border-2 border-dashed p-5 ${c.used ? "opacity-50" : "border-primary/40 bg-primary/[0.03]"}`}>
                  <p className="text-3xl font-extrabold text-primary">{c.type === "PERCENT" ? `${c.value}%` : rupiah(c.value)}</p>
                  <p className="mt-1 font-semibold">{c.name}</p>
                  <p className="mt-3 font-mono text-sm tracking-wider">{c.code}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {c.used ? t("acct.used") : c.validUntil ? t("acct.validUntil", { d: c.validUntil.toLocaleDateString(intl, { day: "numeric", month: "long", year: "numeric" }) }) : t("acct.noExpiry")}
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
                <p className="text-sm font-semibold tracking-widest text-white/60 uppercase">{t("acct.tabFriends")}</p>
                <h2 className="mt-2 text-3xl md:text-4xl">{t("acct.friendsTitle", { pct: loyalty.referralFriendPercent, amount: rupiah(loyalty.referralRewardAmount) })}</h2>
                <p className="mt-2 text-sm text-white/75">
                  {t("acct.friendsText", { amount: rupiah(loyalty.referralRewardAmount) })}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <span className="rounded-xl bg-white px-4 py-2.5 font-mono text-2xl font-bold tracking-widest text-brand" data-testid="referral-code">{refCode}</span>
                  <CopyButton text={refCode} />
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-semibold hover:bg-white/25"
                  >
                    {t("acct.shareWa")}
                  </a>
                </div>
              </div>
              <div className="rounded-3xl border p-6">
                <p className="font-semibold">{t("acct.friendsBooked")}</p>
                {referrals.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">{t("acct.noFriends")}</p>
                ) : (
                  <ul className="mt-3 divide-y text-sm">
                    {referrals.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                        <span>{r.referred.name.split(" ")[0]}</span>
                        <span className={r.status === "REWARDED" ? "font-medium text-emerald-600" : "text-muted-foreground"}>
                          {r.status === "REWARDED" ? t("acct.credit", { amount: rupiah(loyalty.referralRewardAmount) }) : r.status === "VOID" ? t("acct.void") : t("acct.waitingDp")}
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
            <h2 className="text-3xl">{t("acct.profile")}</h2>
            <AvatarUpload hasAvatar={!!profile.avatarKey} initials={initials || "?"} />
            <ActionForm action={saveClientProfile} submitLabel={t("acct.saveProfile")} submitVariant="outline">
              <div className="space-y-1.5">
                <Label htmlFor="p-name">{t("booking.name")}</Label>
                <Input id="p-name" name="name" defaultValue={profile.name} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-phone">{t("booking.phone")}</Label>
                <Input id="p-phone" name="phone" type="tel" defaultValue={profile.phone} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-birth">{t("acct.birthday")}</Label>
                <Input id="p-birth" name="birthDate" type="date" defaultValue={bday} disabled={!!bday} />
                <p className="text-xs text-muted-foreground">
                  {bday ? t("acct.bdaySaved") : t("acct.bdayOnce")}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">{t("booking.email")}: {profile.email}</p>
            </ActionForm>
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl">{t("acct.changePassword")}</h2>
            <ActionForm action={changeClientPassword} submitLabel={t("acct.changePassword")} submitVariant="outline">
              <div className="space-y-1.5">
                <Label htmlFor="current">{t("acct.oldPassword")}</Label>
                <Input id="current" name="current" type="password" autoComplete="current-password" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="next">{t("pages.newPassword")}</Label>
                <Input id="next" name="next" type="password" autoComplete="new-password" minLength={8} required />
              </div>
            </ActionForm>
          </div>
        </section>
        </TabPanel>
        </AkunTabs>
      </main>
      <SiteFooter />
      <InstallPrompt label={t("acct.install")} hint={t("acct.installHint")} />
    </div>
  );
}
