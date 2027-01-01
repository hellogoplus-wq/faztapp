"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import type { FormState } from "@/lib/form";
import { parseShootRates, type ShootRates } from "@/lib/shoot-rate";
import { notifyApplicant, notifyTeamApplication } from "@/lib/notify";

const schema = z.object({
  name: z.string().trim().min(2, "Isi nama lengkap").max(80),
  email: z.string().trim().toLowerCase().email("Email tidak valid"),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{8,20}$/, "Nomor WhatsApp tidak valid"),
  cityId: z.string().trim().optional(),
  cityOther: z.string().trim().max(60).optional(),
  instagram: z.string().trim().max(60).optional(),
  portfolioUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .refine((v) => !v || /^https?:\/\/\S+$/i.test(v), "Link portfolio harus diawali https://"),
  gear: z.string().trim().min(3, "Ceritakan kamera & lensa kamu").max(1000),
  experience: z.string().trim().min(10, "Ceritakan pengalaman foto kamu (min. 10 karakter)").max(2000),
  availability: z.string().trim().max(300).optional(),
});

export async function applyPhotographer(_: FormState, f: FormData): Promise<FormState> {
  // Honeypot anti-bot: kolom tersembunyi yang tidak diisi manusia.
  if (String(f.get("website") ?? "")) redirect("/jadi-fotografer?terkirim=1");
  const raw = Object.fromEntries(["name", "email", "phone", "cityId", "cityOther", "instagram", "portfolioUrl", "gear", "experience", "availability"].map((k) => [k, String(f.get(k) ?? "") || undefined]));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  let rates: ShootRates;
  try {
    rates = parseShootRates(f);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (f.get("agree") !== "on") return { error: "Centang persetujuan dulu ya" };
  const cityId = d.cityId && d.cityId !== "lainnya" ? ((await db.city.findUnique({ where: { id: d.cityId } }))?.id ?? null) : null;
  if (!cityId && !d.cityOther) return { error: "Pilih kota kamu atau tulis kotanya" };
  // Satu pendaftaran aktif per email (30 hari).
  const recent = await db.photographerApplication.findFirst({
    where: { email: d.email, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) }, status: { not: "REJECTED" } },
  });
  if (recent) return { error: "Email ini sudah mendaftar. Tim kami akan menghubungi kamu lewat WhatsApp." };
  const app = await db.photographerApplication.create({
    data: {
      name: d.name,
      email: d.email,
      phone: d.phone,
      cityId,
      cityOther: cityId ? null : d.cityOther,
      instagram: d.instagram?.replace(/^@/, "") || null,
      portfolioUrl: d.portfolioUrl || null,
      gear: d.gear,
      experience: d.experience,
      availability: d.availability || null,
      ...rates,
    },
  });
  after(() => notifyApplicant(app.id, "received"));
  after(() => notifyTeamApplication(app.id));
  redirect("/jadi-fotografer?terkirim=1#daftar");
}
