import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { galleryAccess } from "@/lib/gallery";
import { fmtDate } from "@/lib/util";
import { GalleryClient } from "./GalleryClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Galeri", robots: { index: false, follow: false } };

export default async function GalleryPage({ params }: { params: { token: string } }) {
  const access = await galleryAccess(params.token);
  if (!access) notFound();
  const { booking, gallery } = access;
  const photos = await db.photo.findMany({
    where: { galleryId: gallery.id },
    orderBy: [{ sort: "asc" }, { createdAt: "asc" }],
    include: { comments: { orderBy: { createdAt: "asc" } } },
  });

  return (
    <>
      <header className="gal-head">
        <div className="wrap">
          <div className="brand" style={{ marginBottom: 16 }}>
            <img src="/logo.webp" alt="" />
            FAZT
          </div>
          <h1>{booking.client.name}</h1>
          <p style={{ margin: 0, opacity: 0.9 }}>
            {booking.package.service.name} · {fmtDate(booking.startAt, booking.city.timezone)} · {photos.length} foto
          </p>
        </div>
      </header>
      {!access.published && (
        <div className="wrap" style={{ paddingTop: 16 }}>
          <div className="alert info">Pratinjau staf: galeri ini belum terbit untuk klien.</div>
        </div>
      )}
      <GalleryClient
        token={params.token}
        code={booking.code}
        quota={booking.package.selectionQuota}
        photos={photos.map((p) => ({
          id: p.id,
          filename: p.filename,
          width: p.width,
          height: p.height,
          loved: p.loved,
          selected: p.selected,
          comments: p.comments.map((c) => ({
            id: c.id,
            authorName: c.authorName,
            body: c.body,
            createdAt: c.createdAt.toISOString(),
          })),
        }))}
      />
      <footer className="site-foot">
        <div className="wrap">Fazt jadinya, abadi kenangannya. · @fazt.photo</div>
      </footer>
    </>
  );
}
