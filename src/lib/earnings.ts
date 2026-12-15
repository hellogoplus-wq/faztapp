import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { EARNING_STATUSES, resolveRule, resolvedLabel, ruleLabel, ruleOf, sessionBase, sessionCommission, type PackageRate, type Rule } from "./commission";
import { getSetting } from "./settings";

export async function defaultRule(): Promise<Rule> {
  const f = await getSetting("finance");
  return { type: f.commissionType, value: f.commissionValue };
}

/** Rate per paket (cabang + khusus fotografer). Tanpa userIds = semua. */
export async function loadRates(userIds?: string[]): Promise<PackageRate[]> {
  return db.photographerRate.findMany({
    where: userIds ? { OR: [{ userId: null }, { userId: { in: userIds } }] } : {},
    select: { cityId: true, packageId: true, userId: true, type: true, value: true, addonPercent: true },
  });
}

/** Nilai add-on sesi (tambah waktu, biaya tambahan): semua item selain paket. */
export const addonAmount = (items: { kind: string; amount: number }[]) => items.filter((i) => i.kind !== "PACKAGE").reduce((s, i) => s + i.amount, 0);

/** Komisi satu sesi untuk fotografernya sesuai rate paket/cabang. */
export function commissionOf(
  b: { cityId: string; packageId: string; total: number; taxAmount: number; items: { kind: string; amount: number }[] },
  userId: string,
  user: { commissionType: string | null; commissionValue: number | null },
  rates: PackageRate[],
  fallback: Rule,
) {
  const rule = resolveRule({ cityId: b.cityId, packageId: b.packageId, userId }, rates, user, fallback);
  return { rule, label: resolvedLabel(rule), amount: sessionCommission({ total: b.total, taxAmount: b.taxAmount, addonAmount: addonAmount(b.items) }, rule) };
}

/** Sesi yang sudah menghasilkan komisi tapi belum masuk pencairan mana pun. */
export async function unpaidEarnings(userId: string) {
  const [user, fallback, rates] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { commissionType: true, commissionValue: true } }),
    defaultRule(),
    loadRates([userId]),
  ]);
  const rule = ruleOf(user, fallback);
  const bookings = await db.booking.findMany({
    where: { photographerId: userId, status: { in: [...EARNING_STATUSES] }, payoutItem: null },
    orderBy: { shotAt: "asc" },
    include: {
      client: { select: { name: true } },
      city: { select: { name: true, timezone: true } },
      package: { include: { service: true } },
      items: { select: { kind: true, amount: true } },
    },
  });
  const rows = bookings.map((b) => {
    const c = commissionOf(b, userId, user, rates, fallback);
    return { booking: b, base: sessionBase(b), amount: c.amount, rule: c.label, source: c.rule.source };
  });
  const perPackage = rates.some((r) => r.userId === userId || r.userId === null);
  return { rule, label: perPackage ? "sesuai rate paket" : ruleLabel(rule), rows, total: rows.reduce((s, r) => s + r.amount, 0) };
}

/** Buat pencairan dari semua sesi yang belum dibayar. Dipakai fotografer (ajukan) dan admin (bayar langsung). */
export async function createPayout(userId: string, opts: { paidBy?: string; reference?: string; note?: string } = {}) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const { rows, label } = await unpaidEarnings(userId);
  if (!rows.length) throw new Error("Belum ada komisi yang bisa dicairkan");
  const amount = rows.reduce((s, r) => s + r.amount, 0);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"payout:" + userId}))`;
    if (!opts.paidBy && (await tx.payout.findFirst({ where: { userId, status: "REQUESTED" } }))) {
      throw new Error("Masih ada pengajuan pencairan yang menunggu diproses");
    }
    return tx.payout.create({
      data: {
        userId,
        amount,
        status: opts.paidBy ? "PAID" : "REQUESTED",
        bankName: u.bankName,
        bankAccount: u.bankAccount,
        bankHolder: u.bankHolder,
        reference: opts.reference ?? null,
        note: opts.note ?? null,
        decidedAt: opts.paidBy ? new Date() : null,
        decidedById: opts.paidBy ?? null,
        // bookingId unik di PayoutItem: sesi yang sama tidak bisa dibayar dua kali (transaksi gagal jika bentrok).
        items: { create: rows.map((r) => ({ bookingId: r.booking.id, base: r.base, amount: r.amount, rule: r.rule || label })) },
      },
    });
  });
}

/** Batas awal–akhir bulan "YYYY-MM" pada zona waktu tertentu (default WITA). */
export function monthRange(month: string, tz = "Asia/Makassar") {
  const [y, m] = month.split("-").map(Number);
  const toUtc = (yy: number, mm: number) => {
    const guess = new Date(Date.UTC(yy, mm - 1, 1));
    const local = new Date(guess.toLocaleString("en-US", { timeZone: tz }));
    const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
    return new Date(guess.getTime() - (local.getTime() - utc.getTime()));
  };
  return { start: toUtc(y, m), end: m === 12 ? toUtc(y + 1, 1) : toUtc(y, m + 1) };
}

export type MonthReport = Awaited<ReturnType<typeof monthReport>>;

/** Laporan bulanan: uang masuk, refund, diskon, sesi selesai & komisi, per kota & per fotografer. */
export async function monthReport(month: string, scope: { cityId?: { in: string[] } }) {
  const { start, end } = monthRange(month);
  const bookingScope: Prisma.BookingWhereInput = scope;
  const [payments, sessions, created, outstanding, cities, users, fallback, rates, payouts] = await Promise.all([
    db.payment.findMany({ where: { paidAt: { gte: start, lt: end }, booking: bookingScope }, include: { booking: { select: { cityId: true, code: true } } } }),
    db.booking.findMany({
      where: { ...bookingScope, status: { in: [...EARNING_STATUSES] }, shotAt: { gte: start, lt: end } },
      select: {
        id: true,
        cityId: true,
        packageId: true,
        photographerId: true,
        total: true,
        taxAmount: true,
        items: { select: { kind: true, amount: true } },
        payoutItem: { select: { amount: true, payout: { select: { status: true } } } },
      },
    }),
    db.booking.aggregate({ where: { ...bookingScope, createdAt: { gte: start, lt: end }, status: { not: "CANCELLED" } }, _sum: { discountAmount: true, total: true }, _count: { _all: true } }),
    db.booking.findMany({ where: { ...bookingScope, status: { notIn: ["CANCELLED", "COMPLETED"] } }, select: { total: true, paidAmount: true } }),
    db.city.findMany({ where: scope.cityId ? { id: { in: scope.cityId.in } } : {}, orderBy: { name: "asc" } }),
    db.user.findMany({ select: { id: true, name: true, commissionType: true, commissionValue: true, bankName: true, bankAccount: true, bankHolder: true } }),
    defaultRule(),
    loadRates(),
    db.payout.findMany({ where: { decidedAt: { gte: start, lt: end }, status: "PAID" }, select: { amount: true } }),
  ]);
  const userById = Object.fromEntries(users.map((u) => [u.id, u]));
  const inflow = payments.filter((p) => p.amount > 0).reduce((s, p) => s + p.amount, 0);
  const refunds = -payments.filter((p) => p.amount < 0).reduce((s, p) => s + p.amount, 0);
  const byMethod: Record<string, number> = {};
  for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;

  const comm = sessions.map((b) => {
    const base = sessionBase(b);
    const u = b.photographerId ? userById[b.photographerId] : null;
    // Sudah dicairkan → pakai angka yang dibekukan; belum → hitung dari rate paket/cabang saat ini.
    const amount = b.payoutItem ? b.payoutItem.amount : u && b.photographerId ? commissionOf(b, b.photographerId, u, rates, fallback).amount : 0;
    return { ...b, base, commission: amount, paid: b.payoutItem?.payout.status === "PAID" };
  });
  const perCity = cities.map((c) => ({
    id: c.id,
    name: c.name,
    inflow: payments.filter((p) => p.booking.cityId === c.id).reduce((s, p) => s + p.amount, 0),
    sessions: comm.filter((b) => b.cityId === c.id).length,
    sessionValue: comm.filter((b) => b.cityId === c.id).reduce((s, b) => s + b.base, 0),
    commission: comm.filter((b) => b.cityId === c.id).reduce((s, b) => s + b.commission, 0),
  }));
  const pids = [...new Set(comm.map((b) => b.photographerId).filter(Boolean))] as string[];
  const perPhotographer = pids.map((id) => {
    const mine = comm.filter((b) => b.photographerId === id);
    const u = userById[id];
    return {
      id,
      name: u?.name ?? "–",
      rule: rates.some((r) => r.userId === id) ? "rate paket khusus" : rates.length ? "rate paket cabang" : ruleLabel(ruleOf(u ?? { commissionType: null, commissionValue: null }, fallback)),
      sessions: mine.length,
      sessionValue: mine.reduce((s, b) => s + b.base, 0),
      commission: mine.reduce((s, b) => s + b.commission, 0),
      paid: mine.filter((b) => b.paid).reduce((s, b) => s + b.commission, 0),
    };
  });
  const commission = comm.reduce((s, b) => s + b.commission, 0);
  return {
    month,
    start,
    end,
    inflow,
    refunds,
    net: inflow - refunds,
    byMethod,
    discounts: created._sum.discountAmount ?? 0,
    bookingsCreated: created._count._all,
    bookedValue: created._sum.total ?? 0,
    outstanding: outstanding.reduce((s, b) => s + Math.max(0, b.total - b.paidAmount), 0),
    sessions: comm.length,
    sessionValue: comm.reduce((s, b) => s + b.base, 0),
    commission,
    grossProfit: inflow - refunds - commission,
    payoutsPaid: payouts.reduce((s, p) => s + p.amount, 0),
    perCity,
    perPhotographer,
    payments,
  };
}
