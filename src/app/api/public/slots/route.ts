import { db } from "@/lib/db";
import { daySlots } from "@/lib/availability";
import { abs } from "@/lib/seo";

export const dynamic = "force-dynamic";

// Jam yang tersedia (untuk AI agent / integrasi): /api/public/slots?kota=manado&paket=<id>&tanggal=2026-12-20
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const date = q.get("tanggal") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Response.json({ error: "tanggal wajib, format YYYY-MM-DD" }, { status: 400 });
  const city = await db.city.findFirst({ where: { slug: q.get("kota") ?? "", active: true } });
  const pkg = await db.package.findFirst({ where: { id: q.get("paket") ?? "", active: true, prices: { some: { cityId: city?.id ?? "", active: true } } } });
  if (!city || !pkg) return Response.json({ error: "kota/paket tidak ditemukan (lihat /api/public/catalog)" }, { status: 404 });
  const r = await daySlots(city, date, pkg.durationMin);
  return Response.json(
    {
      city: city.slug,
      packageId: pkg.id,
      date,
      timezone: city.timezone,
      offDay: r.offDay,
      available: r.slots.filter((s) => s.available).map((s) => ({ time: s.time, bookingUrl: abs(`/kota/${city.slug}/booking?paket=${pkg.id}&tanggal=${date}&jam=${s.time}`) })),
    },
    { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=60" } },
  );
}
