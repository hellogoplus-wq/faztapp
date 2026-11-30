"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { quote } from "@/lib/pricing";
import { findConflict } from "@/lib/schedule";
import { bookingCode, galleryToken, localToUtc } from "@/lib/util";
import { currentClient, hashClientPassword, normEmail, startClientSession } from "@/lib/client-auth";
import { PASSWORD_MIN } from "@/lib/permissions";

export type BookingFormState = { error?: string; needLogin?: boolean };

const schema = z.object({
  citySlug: z.string().min(1),
  packageId: z.string().min(1, "Pilih paket"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Jam tidak valid"),
  location: z.string().trim().min(3, "Isi lokasi sesi").max(300),
  people: z.coerce.number().int().min(1).max(500).optional(),
  name: z.string().trim().min(2, "Isi nama").max(120),
  phone: z.string().trim().regex(/^[0-9+ \-]{8,20}$/, "Nomor WhatsApp tidak valid"),
  notes: z.string().trim().max(2000).optional(),
  addOnIds: z.array(z.string()).default([]),
});

export async function createBooking(_prev: BookingFormState, form: FormData): Promise<BookingFormState> {
  const parsed = schema.safeParse({
    citySlug: form.get("citySlug"),
    packageId: form.get("packageId"),
    date: form.get("date"),
    time: form.get("time"),
    location: form.get("location"),
    people: form.get("people") || undefined,
    name: form.get("name"),
    phone: form.get("phone"),
    notes: form.get("notes") || undefined,
    addOnIds: form.getAll("addOnIds").map(String),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;

  // Akun klien: pakai yang sedang login, atau buat baru dari email + password.
  const me = await currentClient();
  let newAccount: { email: string; passwordHash: string } | null = null;
  if (!me) {
    const email = normEmail(String(form.get("email") ?? ""));
    const password = String(form.get("password") ?? "");
    if (!z.string().email().safeParse(email).success) return { error: "Email tidak valid" };
    if (password.length < PASSWORD_MIN) return { error: `Password minimal ${PASSWORD_MIN} karakter` };
    if (await db.client.findUnique({ where: { email } })) {
      return { error: "Email sudah terdaftar. Masuk dulu dengan akun itu, lalu booking lagi.", needLogin: true };
    }
    newAccount = { email, passwordHash: await hashClientPassword(password) };
  }

  const city = await db.city.findUnique({ where: { slug: v.citySlug } });
  if (!city || !city.active) return { error: "Kota tidak tersedia" };

  const pkg = await db.package.findFirst({
    where: { id: v.packageId, active: true, service: { active: true } },
    include: { service: true, prices: { where: { cityId: city.id, active: true } } },
  });
  if (!pkg || pkg.prices.length === 0) return { error: "Paket tidak tersedia di kota ini" };
  if (pkg.maxPeople && v.people && v.people > pkg.maxPeople) {
    return { error: `Paket ini maksimal ${pkg.maxPeople} orang` };
  }

  const addOns = v.addOnIds.length
    ? await db.addOn.findMany({
        where: { id: { in: v.addOnIds }, active: true },
        include: { prices: { where: { cityId: city.id, active: true } } },
      })
    : [];
  const validAddOns = addOns.filter((a) => a.prices.length > 0);

  const startAt = localToUtc(v.date, v.time, city.timezone);
  if (Number.isNaN(startAt.getTime())) return { error: "Tanggal/jam tidak valid" };
  if (startAt.getTime() < Date.now() + 2 * 3_600_000) return { error: "Booking minimal 2 jam dari sekarang" };
  const endAt = new Date(startAt.getTime() + pkg.durationMin * 60_000);

  const items = [
    { kind: "PACKAGE", refId: pkg.id, name: `${pkg.service.name} · ${pkg.name}`, unitPrice: pkg.prices[0].amount },
    ...validAddOns.map((a) => ({ kind: "ADDON", refId: a.id, name: a.name, unitPrice: a.prices[0].amount })),
  ];
  const q = quote(
    items.map((i) => i.unitPrice),
    { enabled: city.taxEnabled, name: city.taxName, rateBp: city.taxRateBp, inclusive: city.pricesIncludeTax },
    city.depositPercent,
  );

  const result = await db
    .$transaction(async (tx) => {
    // Kunci per kota agar dua booking bersamaan tidak lolos cek bentrok.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${city.id}))`;
    const windowMs = (city.bufferMinutes + 24 * 60) * 60_000;
    const nearby = await tx.booking.findMany({
      where: {
        cityId: city.id,
        status: { not: "CANCELLED" },
        startAt: { gte: new Date(startAt.getTime() - windowMs), lte: new Date(endAt.getTime() + windowMs) },
      },
      select: { id: true, startAt: true, endAt: true },
    });
    if (findConflict({ startAt, endAt }, nearby, city.bufferMinutes)) return null;

    const client = me
      ? await tx.client.update({ where: { id: me.id }, data: { name: v.name, phone: v.phone } })
      : await tx.client.create({ data: { name: v.name, phone: v.phone, ...newAccount! } });
    return tx.booking.create({
      data: {
        code: bookingCode(),
        cityId: city.id,
        clientId: client.id,
        packageId: pkg.id,
        startAt,
        endAt,
        location: v.location,
        people: v.people,
        notes: v.notes,
        portfolioConsent: form.get("portfolioConsent") === "on",
        subtotal: q.subtotal,
        taxName: q.taxName,
        taxRateBp: q.taxRateBp,
        taxInclusive: q.taxInclusive,
        taxAmount: q.taxAmount,
        total: q.total,
        depositAmount: q.depositAmount,
        items: { create: items.map((i) => ({ ...i, qty: 1, amount: i.unitPrice })) },
        gallery: { create: { token: galleryToken() } },
      },
    });
  })
    .catch((e: { code?: string }) => {
      if (e?.code === "P2002") return "EMAIL_TAKEN" as const; // email didaftarkan bersamaan
      throw e;
    });

  if (result === "EMAIL_TAKEN") return { error: "Email sudah terdaftar. Masuk dulu dengan akun itu.", needLogin: true };
  if (!result) return { error: "Jadwal itu sudah terisi. Coba jam lain atau hubungi kami via WhatsApp." };
  if (!me) await startClientSession(result.clientId);
  redirect(`/b/${result.code}`);
}
