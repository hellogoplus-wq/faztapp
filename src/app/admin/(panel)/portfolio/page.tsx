import Link from "next/link";
import { ExternalLink, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminPage, Panel } from "@/components/admin/page";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { AUTO_PICK } from "@/lib/portfolio";
import { deletePortfolioItem } from "../../actions";
import { PortfolioUploader } from "./uploader";
import { AlbumForm } from "./album-form";

export default async function PortfolioAdmin() {
  await requirePagePerm("portfolio.manage");
  const [albums, items, services, cities, consented] = await Promise.all([
    db.portfolioAlbum.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "desc" }], include: { _count: { select: { items: true } }, items: { take: 1, orderBy: [{ sort: "asc" }, { createdAt: "asc" }], select: { id: true } } } }),
    db.portfolioItem.findMany({ where: { albumId: null }, orderBy: [{ sort: "asc" }, { createdAt: "desc" }], include: { service: true, city: true } }),
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" } }),
    db.city.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.booking.findMany({
      where: { portfolioConsent: true, status: { in: ["PUBLISHED", "COMPLETED"] } },
      orderBy: { publishedAt: "desc" },
      take: 30,
      include: { client: true, package: { include: { service: true } }, gallery: { select: { _count: { select: { photos: { where: { portfolio: true } } } } } } },
    }),
  ]);

  return (
    <AdminPage
      title="Portfolio"
      description="Tampil di landing page, halaman /portfolio, dan halaman kota: foto upload manual + foto dari galeri klien yang mengizinkan (otomatis masuk portfolio kota sesinya)."
      actions={<Button asChild variant="outline" size="sm"><Link href="/portfolio" target="_blank"><ExternalLink /> Lihat halaman</Link></Button>}
    >
      <Panel title={`Album (${albums.length})`} description="Satu album = satu cerita (wedding, prewed, dll.). Tampil sebagai kartu di landing & /portfolio, dibuka jadi galeri lengkap. Download file asli pakai password per album. Album internal tidak tampil di mana pun dan hanya bisa dibuka lewat link + password. Terpisah dari galeri booking klien.">
        {albums.length > 0 && (
          <ul className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="album-list">
            {albums.map((a) => {
              const cover = a.coverId ?? a.items[0]?.id;
              return (
                <li key={a.id}>
                  <Link href={`/admin/portfolio/album/${a.id}`} className="flex items-center gap-3 rounded-xl border p-2 hover:bg-muted/50">
                    {cover ? <img src={`/api/portfolio/m/${cover}/thumb`} alt="" className="size-14 rounded-lg object-cover" /> : <span className="size-14 rounded-lg bg-muted" />}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{a.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {a._count.items} foto{a.internal ? " · 🔐 internal" : ""}{a.downloadHash ? " · 🔒 download" : ""}{a.featured && !a.internal ? " · landing" : ""}{a.active ? "" : " · nonaktif"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <details className="rounded-xl border p-3" open={albums.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold">+ Album baru</summary>
          <div className="mt-3">
            <AlbumForm services={services.map((s) => ({ id: s.id, name: s.name }))} cities={cities} />
          </div>
        </details>
      </Panel>

      <Panel title="Upload manual (foto lepas)">
        <PortfolioUploader services={services.map((s) => ({ id: s.id, name: s.name }))} cities={cities} />
      </Panel>

      {items.length > 0 && (
        <Panel title={`Foto manual (${items.length})`}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8" data-testid="manual-portfolio">
            {items.map((i) => (
              <figure key={i.id} className="group relative">
                <img src={`/api/portfolio/m/${i.id}/thumb`} alt={i.title ?? ""} className="aspect-square w-full rounded-lg object-cover" loading="lazy" />
                <figcaption className="mt-1 truncate text-[11px] text-muted-foreground">{i.title ?? i.service?.name ?? "–"}{i.city ? ` · ${i.city.name}` : ""}</figcaption>
                <form action={deletePortfolioItem.bind(null, i.id)} className="absolute top-1 right-1">
                  <ConfirmButton message="Hapus foto ini dari portfolio?" className="rounded-full bg-black/60 p-1.5 text-white" aria-label="Hapus foto portfolio">
                    <Trash2 className="size-3.5" />
                  </ConfirmButton>
                </form>
              </figure>
            ))}
          </div>
        </Panel>
      )}

      <Panel
        title="Dari galeri klien"
        description={`Hanya galeri yang klien izinkan. Jika ada foto ber-★ di galeri itu, hanya foto ★ yang tampil; jika belum ada, otomatis ${AUTO_PICK} foto pertama (favorit klien didahulukan). Pilih ★ di detail booking.`}
      >
        {consented.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada klien yang mengizinkan.</p>
        ) : (
          <ul className="divide-y text-sm">
            {consented.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/admin/bookings/${b.id}`} className="hover:underline">{b.client.name} · {b.package.service.name}</Link>
                <span className="text-muted-foreground">
                  {b.gallery?._count.photos ? `${b.gallery._count.photos} foto ★` : `otomatis ${AUTO_PICK} foto`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AdminPage>
  );
}
