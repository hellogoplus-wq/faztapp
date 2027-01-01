import Link from "next/link";
import { CalendarPlus, ExternalLink, AtSign, Mail, MessageCircle, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { Check } from "@/components/admin/form-bits";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { shootRatesText } from "@/lib/shoot-rate";
import { fmtDateTime, waLink } from "@/lib/util";
import { googleCalendarUrl } from "@/lib/ics";
import { cn } from "@/lib/utils";
import { approveApplication, deleteApplication, rejectApplication, saveApplicationNote, scheduleInterview } from "./actions";

export const metadata = { title: "Pendaftar fotografer" };

const STATUS: Record<string, { label: string; cls: string }> = {
  NEW: { label: "Baru", cls: "bg-amber-400/20 text-amber-800 dark:text-amber-300" },
  CONTACTED: { label: "Sudah dihubungi", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  INTERVIEW: { label: "Interview", cls: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
  APPROVED: { label: "Diterima", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  REJECTED: { label: "Ditolak", cls: "bg-muted text-muted-foreground" },
};
const TABS: { key: string; label: string; where: { status: string | { in: string[] } } }[] = [
  { key: "aktif", label: "Perlu diproses", where: { status: { in: ["NEW", "CONTACTED", "INTERVIEW"] } } },
  { key: "diterima", label: "Diterima", where: { status: "APPROVED" } },
  { key: "ditolak", label: "Ditolak", where: { status: "REJECTED" } },
];

const localParts = (d: Date, tz: string) => {
  const s = d.toLocaleString("sv-SE", { timeZone: tz, hour12: false }); // "2026-12-03 14:30:00"
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};

export default async function ApplicantsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requirePagePerm("records.delete");
  const tabKey = (await searchParams).tab ?? "aktif";
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const [apps, counts, cities] = await Promise.all([
    db.photographerApplication.findMany({ where: tab.where, orderBy: { createdAt: "desc" }, include: { city: true }, take: 100 }),
    Promise.all(TABS.map((t) => db.photographerApplication.count({ where: t.where }))),
    db.city.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const firstName = me.name.split(" ")[0];

  return (
    <AdminPage
      title="Pendaftar fotografer"
      description="Dari halaman Jadi Fotografer. Alur: chat WhatsApp → jadwalkan interview Zoom → terima (akun portal otomatis dibuat) atau tolak. Khusus Owner."
    >
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t, i) => (
          <Link
            key={t.key}
            href={`/admin/pelamar?tab=${t.key}`}
            className={cn("rounded-full border px-4 py-1.5 text-sm", t.key === tab.key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {t.label} <span className="opacity-70">({counts[i]})</span>
          </Link>
        ))}
        <Link href="/jadi-fotografer" target="_blank" className="ml-auto inline-flex items-center gap-1 text-sm text-primary hover:underline">
          Lihat halaman pendaftaran <ExternalLink className="size-3.5" />
        </Link>
      </div>

      {apps.length === 0 && <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">Belum ada pendaftar di sini.</p>}

      <ul className="space-y-4" data-testid="applicants">
        {apps.map((a) => {
          const tz = a.city?.timezone ?? "Asia/Makassar";
          const st = STATUS[a.status] ?? STATUS.NEW;
          const wa = waLink(
            a.phone,
            `Halo ${a.name.split(" ")[0]}, saya ${firstName} dari Fazt Photo. Terima kasih sudah mendaftar jadi fotografer Fazt! Boleh kenalan sebentar dan atur jadwal interview online (Zoom)?`,
          );
          const iv = a.interviewAt ? localParts(a.interviewAt, tz) : null;
          const cal = a.interviewAt
            ? googleCalendarUrl({
                uid: `interview-${a.id}`,
                title: `Interview fotografer: ${a.name}`,
                start: a.interviewAt,
                end: new Date(a.interviewAt.getTime() + 30 * 60_000),
                location: a.meetingUrl ?? "Online",
                description: `WA ${a.phone} · ${a.email}${a.meetingUrl ? `\nLink: ${a.meetingUrl}` : ""}`,
              })
            : null;
          const open = a.status !== "APPROVED" && a.status !== "REJECTED";
          return (
            <li key={a.id} className="space-y-4 rounded-2xl border p-5" data-testid="applicant">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold">{a.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {a.city?.name ?? `${a.cityOther} (kota baru)`} · daftar {fmtDateTime(a.createdAt, tz)}
                  </p>
                </div>
                <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", st.cls)} data-testid="applicant-status">{st.label}</span>
              </div>

              <div className="flex flex-wrap gap-2 text-sm">
                <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 font-medium text-white hover:bg-emerald-700" data-testid="applicant-wa">
                  <MessageCircle className="size-4" /> Chat WhatsApp
                </a>
                <a href={`mailto:${a.email}`} className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 hover:bg-muted"><Mail className="size-4" /> {a.email}</a>
                {a.instagram && (
                  <a href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 hover:bg-muted">
                    <AtSign className="size-4" /> @{a.instagram}
                  </a>
                )}
                {a.portfolioUrl && (
                  <a href={a.portfolioUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 hover:bg-muted">
                    <ExternalLink className="size-4" /> Portfolio
                  </a>
                )}
              </div>

              <dl className="grid gap-3 text-sm md:grid-cols-3">
                <div><dt className="text-muted-foreground">Kamera & lensa</dt><dd className="whitespace-pre-line">{a.gear}</dd></div>
                <div><dt className="text-muted-foreground">Pengalaman</dt><dd className="whitespace-pre-line">{a.experience}</dd></div>
                <div><dt className="text-muted-foreground">Waktu motret</dt><dd>{a.availability ?? "–"}</dd></div>
                <div className="md:col-span-3" data-testid="applicant-rates"><dt className="text-muted-foreground">Rate shoot only</dt><dd>{shootRatesText(a) ?? "–"}</dd></div>
              </dl>

              {a.interviewAt && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-violet-500/10 p-3 text-sm" data-testid="interview-info">
                  <Video className="size-4 text-violet-600" />
                  <span>Interview <b>{fmtDateTime(a.interviewAt, tz)}</b></span>
                  {a.meetingUrl && <a href={a.meetingUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">Buka link meeting</a>}
                  {cal && (
                    <a href={cal} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      <CalendarPlus className="size-4" /> Simpan ke Google Calendar
                    </a>
                  )}
                </div>
              )}

              {open && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <ActionForm action={saveApplicationNote} submitLabel="Simpan catatan" submitSize="sm" submitVariant="outline" className="rounded-xl bg-muted/40 p-4">
                    <input type="hidden" name="id" value={a.id} />
                    <Label htmlFor={`notes-${a.id}`}>Catatan (hasil chat / interview)</Label>
                    <Textarea id={`notes-${a.id}`} name="notes" rows={3} defaultValue={a.notes ?? ""} className="bg-background" />
                    {a.status === "NEW" && <Check name="contacted" label="Sudah dihubungi via WhatsApp" defaultChecked />}
                  </ActionForm>

                  <ActionForm action={scheduleInterview} submitLabel={a.interviewAt ? "Ubah jadwal interview" : "Jadwalkan interview"} submitSize="sm" className="rounded-xl bg-muted/40 p-4">
                    <input type="hidden" name="id" value={a.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`d-${a.id}`}>Tanggal</Label>
                        <Input id={`d-${a.id}`} name="date" type="date" required defaultValue={iv?.date} className="bg-background" />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`t-${a.id}`}>Jam ({tz === "Asia/Jakarta" ? "WIB" : tz === "Asia/Jayapura" ? "WIT" : "WITA"})</Label>
                        <Input id={`t-${a.id}`} name="time" type="time" required defaultValue={iv?.time} className="bg-background" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`m-${a.id}`}>
                        Link Zoom / Google Meet{" "}
                        <a href="https://zoom.us/meeting/schedule" target="_blank" rel="noreferrer" className="font-normal text-primary hover:underline">(buat Zoom)</a>
                      </Label>
                      <Input id={`m-${a.id}`} name="meetingUrl" type="url" placeholder="https://zoom.us/j/..." defaultValue={a.meetingUrl ?? ""} className="bg-background" />
                    </div>
                    <Check name="sendEmail" label="Kirim undangan ke email pendaftar" defaultChecked />
                  </ActionForm>
                </div>
              )}

              {open && (
                <div className="flex flex-wrap items-end gap-3 border-t pt-4">
                  <ActionForm action={approveApplication} submitLabel="Terima & buat akun" submitSize="sm" className="flex-row flex-wrap items-end gap-2" confirmText={`Terima ${a.name} jadi fotografer? Akun portal dibuat & email sambutan dikirim.`}>
                    <input type="hidden" name="id" value={a.id} />
                    <div className="space-y-1">
                      <Label htmlFor={`c-${a.id}`} className="text-xs">Kota tugas</Label>
                      <NativeSelect id={`c-${a.id}`} name="cityId" defaultValue={a.cityId ?? ""} className="w-48 [&_select]:h-8">
                        <NativeSelectOption value="">Semua kota</NativeSelectOption>
                        {cities.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                      </NativeSelect>
                    </div>
                  </ActionForm>
                  <ActionForm action={rejectApplication} submitLabel="Tolak" submitSize="sm" submitVariant="outline" className="flex-row items-end gap-2" confirmText={`Tolak pendaftaran ${a.name}?`}>
                    <input type="hidden" name="id" value={a.id} />
                    <Check name="sendEmail" label="Kirim email" defaultChecked />
                  </ActionForm>
                </div>
              )}

              {!open && (
                <div className="flex flex-wrap items-center gap-3 border-t pt-4 text-sm">
                  {a.status === "APPROVED" && <Badge variant="secondary">Akun portal aktif</Badge>}
                  {a.status === "APPROVED" && <Link href="/admin/fotografer" className="text-primary hover:underline">Lihat di daftar Fotografer</Link>}
                  {a.notes && <span className="text-muted-foreground">Catatan: {a.notes}</span>}
                  <ActionForm action={deleteApplication} submitLabel="Hapus data" submitSize="sm" submitVariant="ghost" className="ml-auto" confirmText={`Hapus data pendaftar ${a.name}?`}>
                    <input type="hidden" name="id" value={a.id} />
                  </ActionForm>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </AdminPage>
  );
}
