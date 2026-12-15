import Link from "next/link";
import { Banknote, Wallet } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { unpaidEarnings } from "@/lib/earnings";
import { rupiah } from "@/lib/pricing";
import { fmtDateTime } from "@/lib/util";
import { cn } from "@/lib/utils";
import { requestPayout } from "../actions";

export const metadata = { title: "Pendapatan" };

const STATUS = { REQUESTED: ["Diproses", "bg-amber-500/15 text-amber-700"], PAID: ["Sudah ditransfer", "bg-emerald-500/15 text-emerald-700"], REJECTED: ["Ditolak", "bg-destructive/10 text-destructive"] } as const;

export default async function Earnings() {
  const me = await requirePagePerm("gallery.manage");
  const [unpaid, payouts, user] = await Promise.all([
    unpaidEarnings(me.id),
    db.payout.findMany({ where: { userId: me.id }, orderBy: { requestedAt: "desc" }, take: 30, include: { _count: { select: { items: true } } } }),
    db.user.findUniqueOrThrow({ where: { id: me.id } }),
  ]);
  const pending = payouts.find((p) => p.status === "REQUESTED");
  const paidTotal = payouts.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0);
  const hasBank = !!(user.bankName && user.bankAccount && user.bankHolder);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl">Pendapatan</h1>
        <p className="text-sm text-muted-foreground">Bayaran {unpaid.label} (rate bisa berbeda per paket & kota). Dihitung setelah galeri terbit ke klien.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-3xl bg-brand p-6 text-white" data-testid="unpaid-total">
          <p className="flex items-center gap-2 text-sm text-white/70"><Wallet className="size-4" /> Belum dicairkan</p>
          <p className="mt-2 font-display text-4xl">{rupiah(unpaid.total)}</p>
          <p className="text-xs text-white/60">{unpaid.rows.length} sesi</p>
        </div>
        <div className="rounded-3xl border bg-background p-6">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Banknote className="size-4" /> Total sudah ditransfer</p>
          <p className="mt-2 font-display text-4xl">{rupiah(paidTotal)}</p>
        </div>
      </div>

      {pending ? (
        <p className="rounded-2xl bg-amber-500/10 px-4 py-3 text-sm">Pengajuan {rupiah(pending.amount)} sedang diproses tim finance.</p>
      ) : unpaid.total > 0 ? (
        hasBank ? (
          <ActionForm action={requestPayout} submitLabel={`Ajukan pencairan ${rupiah(unpaid.total)}`} submitClassName="h-12 w-full rounded-full text-base" confirmText={`Ajukan pencairan ${rupiah(unpaid.total)} ke ${user.bankName} ${user.bankAccount}?`}>
            <p className="text-sm text-muted-foreground">Ditransfer ke {user.bankName} {user.bankAccount} a.n. {user.bankHolder}.</p>
          </ActionForm>
        ) : (
          <p className="rounded-2xl border border-dashed px-4 py-3 text-sm">
            Lengkapi rekening pencairan di <Link href="/fotografer/profil" className="font-semibold text-primary hover:underline">Profil</Link> untuk mengajukan pencairan.
          </p>
        )
      ) : null}

      <section className="space-y-3">
        <h2 className="text-2xl">Sesi belum dicairkan</h2>
        {unpaid.rows.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Tidak ada. Komisi muncul setelah galeri sesi kamu terbit.</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-background text-sm">
            {unpaid.rows.map((r) => (
              <li key={r.booking.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.booking.client.name} · {r.booking.package.service.name}</p>
                  <p className="text-xs text-muted-foreground">{r.booking.shotAt && fmtDateTime(r.booking.shotAt, r.booking.city.timezone)} · {r.booking.city.name} · {r.booking.package.name} · {r.rule}</p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">{rupiah(r.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {payouts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl">Riwayat pencairan</h2>
          <ul className="divide-y rounded-2xl border bg-background text-sm" data-testid="payout-history">
            {payouts.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-semibold tabular-nums">{rupiah(p.amount)} <span className="font-normal text-muted-foreground">· {p._count.items} sesi</span></p>
                  <p className="text-xs text-muted-foreground">
                    {p.requestedAt.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                    {p.reference ? ` · ref ${p.reference}` : ""}{p.status === "REJECTED" && p.note ? ` · ${p.note}` : ""}
                  </p>
                </div>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS[p.status as keyof typeof STATUS]?.[1])}>{STATUS[p.status as keyof typeof STATUS]?.[0] ?? p.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
