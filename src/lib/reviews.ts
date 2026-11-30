import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { publicName } from "./review-pure";

export type PublicReview = { id: string; name: string; rating: number; message: string; service: string; city: string; reply: string | null; date: string };

/** Testimoni yang tampil di website: klien mengizinkan + tim memilih tampil. */
export async function publicReviews(opts: { citySlug?: string; take?: number } = {}): Promise<PublicReview[]> {
  const rows = await db.review.findMany({
    where: { isPublic: true, published: true, ...(opts.citySlug ? { booking: { city: { slug: opts.citySlug } } } : {}) },
    orderBy: [{ rating: "desc" }, { createdAt: "desc" }],
    take: opts.take ?? 6,
    include: { booking: { include: { client: true, city: true, package: { include: { service: true } } } } },
  });
  return rows.map((r) => ({
    id: r.id,
    name: publicName(r.booking.client.name),
    rating: r.rating,
    message: r.message,
    service: r.booking.package.service.name,
    city: r.booking.city.name,
    reply: r.reply,
    date: r.createdAt.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: r.booking.city.timezone }),
  }));
}

/** Rata-rata & jumlah rating. */
export async function ratingSummary(where: Prisma.ReviewWhereInput = {}) {
  const a = await db.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } });
  return { avg: a._avg.rating ?? null, count: a._count._all };
}
