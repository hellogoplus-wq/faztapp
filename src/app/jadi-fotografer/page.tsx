import Link from "next/link";
import { CalendarCheck, CheckCircle2, LineChart, MessageCircle, Sparkles, Users, Video, Wallet } from "lucide-react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { db } from "@/lib/db";
import { ShootRateFields } from "@/components/staff/shoot-rate-fields";
import { applyPhotographer } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Jadi Fotografer Fazt: extra income dari foto",
  description: "Gabung jadi fotografer Fazt Photo. Jadwal atur sendiri, klien dari kami, pendapatan bisa ditarik kapan saja dan 100% bisa ditracking.",
  alternates: { canonical: "/jadi-fotografer" },
  openGraph: {
    title: "Jadi Fotografer Fazt – Dapatkan extra income dari foto",
    description: "Jadwal atur sendiri, klien dari Fazt, pendapatan bisa ditarik kapan saja & 100% bisa ditracking. Daftar sekarang!",
    url: "/jadi-fotografer",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Jadi Fotografer Fazt – Dapatkan extra income dari foto",
    description: "Jadwal atur sendiri, klien dari Fazt, pendapatan bisa ditarik kapan saja & 100% bisa ditracking.",
  },
};

const BENEFITS = [
  { icon: CalendarCheck, title: "Jadwal atur sendiri", text: "Tandai jam kosongmu, terima sesi yang cocok, tolak yang tidak. Kamu yang pegang kendali." },
  { icon: Wallet, title: "Tarik pendapatan kapan saja", text: "Komisi tiap sesi langsung tercatat. Ajukan pencairan ke rekeningmu kapan pun kamu mau." },
  { icon: LineChart, title: "100% bisa ditracking", text: "Setiap sesi, galeri, komisi, dan pencairan terlihat jelas di portal fotografer. Tanpa catatan manual." },
  { icon: Users, title: "Klien dari Fazt", text: "Kami yang urus marketing, booking, dan pembayaran klien. Kamu fokus memotret." },
  { icon: Sparkles, title: "Editing lebih ringan", text: "Upload foto, auto-tone Fazt style membantu warna seragam supaya galeri siap besok." },
  { icon: CheckCircle2, title: "Portfolio makin kuat", text: "Karya terbaikmu tampil di website Fazt dan dilihat calon klien di kotamu." },
];
const STEPS = [
  { icon: CheckCircle2, title: "Daftar", text: "Isi form di bawah (5 menit)." },
  { icon: MessageCircle, title: "Chat WhatsApp", text: "Tim Fazt menghubungi kamu untuk kenalan." },
  { icon: Video, title: "Interview Zoom", text: "Ngobrol ±30 menit soal karya & cara kerja." },
  { icon: Sparkles, title: "Mulai terima sesi", text: "Akun portal aktif, atur jadwal, dan mulai foto." },
];

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ terkirim?: string }> }) {
  const sent = (await searchParams).terkirim === "1";
  const cities = await db.city.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const field = (id: string, label: string, props: React.ComponentProps<"input"> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} className="h-11" {...props} />
    </div>
  );
  return (
    <div className="bg-paper">
      <SiteHeader />
      <main>
        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto max-w-5xl px-4 py-16 md:py-24">
            <p className="text-sm font-semibold tracking-widest uppercase opacity-80">Karier fotografer</p>
            <h1 className="mt-3 max-w-3xl text-4xl leading-tight md:text-6xl">Dapatkan extra income dari foto</h1>
            <p className="mt-5 max-w-2xl text-lg opacity-90">
              Gabung jadi fotografer Fazt Photo. Jadwal kamu atur sendiri, klien kami yang carikan, dan pendapatan bisa ditarik kapan saja. Semua 100% bisa ditracking.
            </p>
            <Link href="#daftar" className="mt-8 inline-flex h-12 items-center rounded-full bg-white px-7 font-semibold text-primary transition hover:bg-white/90">
              Daftar jadi fotografer
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="text-3xl md:text-4xl">Kenapa motret bareng Fazt?</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="join-benefits">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border bg-background p-5">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
                <h3 className="mt-4 font-sans text-lg font-bold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-14">
          <h2 className="text-3xl md:text-4xl">Cara bergabung</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-2xl border bg-background p-5">
                <span className="text-xs font-semibold text-primary">Langkah {i + 1}</span>
                <div className="mt-2 flex items-center gap-2">
                  <Icon className="size-5 text-primary" />
                  <h3 className="font-sans font-bold">{title}</h3>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="daftar" className="mx-auto max-w-2xl scroll-mt-20 px-4 pb-20">
          <div className="rounded-3xl border bg-background p-6 shadow-sm md:p-8">
            {sent ? (
              <div className="py-6 text-center" data-testid="apply-sent">
                <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
                <h2 className="mt-4 text-3xl">Pendaftaran terkirim!</h2>
                <p className="mt-2 text-muted-foreground">Terima kasih. Tim Fazt akan menghubungi kamu lewat WhatsApp untuk kenalan dan menjadwalkan interview Zoom. Cek juga email kamu.</p>
                <Link href="/" className="mt-6 inline-block text-primary hover:underline">Kembali ke beranda</Link>
              </div>
            ) : (
              <>
                <h2 className="text-3xl">Daftar jadi fotografer</h2>
                <p className="mt-1 text-sm text-muted-foreground">Data kamu hanya dipakai untuk proses rekrutmen Fazt.</p>
                <ActionForm action={applyPhotographer} submitLabel="Kirim pendaftaran" submitClassName="h-11 w-full rounded-full text-base" className="mt-6">
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
                  {field("name", "Nama lengkap", { required: true, autoComplete: "name" })}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field("phone", "No. WhatsApp", { required: true, type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "08xx" })}
                    {field("email", "Email", { required: true, type: "email", autoComplete: "email" })}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="cityId">Kota</Label>
                      <NativeSelect id="cityId" name="cityId" className="w-full [&_select]:h-11" defaultValue="">
                        <NativeSelectOption value="" disabled>Pilih kota</NativeSelectOption>
                        {cities.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                        <NativeSelectOption value="lainnya">Kota lain</NativeSelectOption>
                      </NativeSelect>
                    </div>
                    {field("cityOther", "Kota lain (jika tidak ada di daftar)", { placeholder: "mis. Bitung" })}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {field("instagram", "Instagram (opsional)", { placeholder: "@username" })}
                    {field("portfolioUrl", "Link portfolio (opsional)", { type: "url", placeholder: "https://drive.google.com/..." })}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gear">Kamera & lensa</Label>
                    <Textarea id="gear" name="gear" required rows={2} placeholder="mis. Sony A7 III, 35mm f/1.8, 85mm f/1.8, flash Godox" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="experience">Pengalaman foto</Label>
                    <Textarea id="experience" name="experience" required rows={4} placeholder="Sudah berapa lama memotret? Jenis sesi yang biasa kamu kerjakan (wisuda, keluarga, couple, event)?" />
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Rate shoot only (opsional)</legend>
                    <p className="text-xs text-muted-foreground">Bayaran yang kamu harapkan untuk memotret saja, tanpa edit. Jadi bahan obrolan saat interview, bukan rate final.</p>
                    <ShootRateFields inputClassName="h-11" />
                  </fieldset>
                  {field("availability", "Kapan biasanya kamu bisa motret? (opsional)", { placeholder: "mis. Sabtu–Minggu, weekday sore" })}
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-[var(--primary)]" />
                    <span>
                      Saya bersedia dihubungi tim Fazt lewat WhatsApp & email untuk proses rekrutmen, dan sudah membaca{" "}
                      <Link href="/syarat-fotografer" target="_blank" className="text-primary underline">Syarat & Ketentuan Mitra Fotografer</Link>.
                    </span>
                  </label>
                </ActionForm>
              </>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
