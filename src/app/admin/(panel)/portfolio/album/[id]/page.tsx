import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, ImageIcon, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminPage, Panel } from "@/components/admin/page";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { deleteAlbum, deletePortfolioItem, setAlbumCover } from "../../../../actions";
import { AlbumForm } from "../../album-form";
import { AlbumUploader } from "../../album-uploader";
import { CopyLink } from "@/components/admin/copy-link";

export default async function AlbumAdmin({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePerm("portfolio.manage");
  const { id } = await params;
  const [a, services, cities] = await Promise.all([
    db.portfolioAlbum.findUnique({ where: { id }, include: { items: { orderBy: [{ sort: "asc" }, { createdAt: "asc" }] } } }),
    db.service.findMany({ where: { active: true }, orderBy: { sort: "asc" }, select: { id: true, name: true } }),
    db.city.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!a) notFound();
  const coverId = a.coverId ?? a.items[0]?.id;
  return (
    <AdminPage
      title={a.title}
      description={`${a.items.length} foto · /portfolio/album/${a.slug}${a.internal ? " · internal (tidak tampil di landing/portfolio)" : ""}${a.active ? "" : " · nonaktif"}`}
      actions={
        <div className="flex gap-2">
          <Button asChild variant="ghost" size="sm"><Link href="/admin/portfolio"><ArrowLeft /> Portfolio</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href={`/portfolio/album/${a.slug}`} target="_blank"><ExternalLink /> Lihat album</Link></Button>
        </div>
      }
    >
      {a.internal && (
        <Panel title="Bagikan album internal" description="Kirim link ini bersama password lihat album. Album tidak muncul di landing page, /portfolio, maupun Google." data-testid="album-share">
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg bg-muted px-3 py-2 text-sm">{`${process.env.APP_URL ?? ""}/portfolio/album/${a.slug}`}</code>
            <CopyLink text={`${process.env.APP_URL ?? ""}/portfolio/album/${a.slug}`} />
          </div>
          {!a.viewHash && <p className="mt-2 text-sm font-medium text-destructive">Belum ada password lihat album, isi di Detail album.</p>}
        </Panel>
      )}
      <Panel title="Foto album">
        <AlbumUploader albumId={a.id} startSort={a.items.length} />
        {a.items.length > 0 && (
          <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8" data-testid="album-items">
            {a.items.map((i) => (
              <figure key={i.id} className="group relative">
                <img src={`/api/portfolio/m/${i.id}/thumb`} alt="" className={`aspect-square w-full rounded-lg object-cover ${i.id === coverId ? "ring-3 ring-primary" : ""}`} loading="lazy" />
                {i.id === coverId ? (
                  <span className="absolute top-1 left-1 inline-flex items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-white"><Star className="size-3" /> Cover</span>
                ) : (
                  <form action={setAlbumCover.bind(null, a.id, i.id)} className="absolute top-1 left-1">
                    <button className="inline-flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Jadikan cover">
                      <ImageIcon className="size-3" /> Cover
                    </button>
                  </form>
                )}
                <form action={deletePortfolioItem.bind(null, i.id)} className="absolute top-1 right-1">
                  <ConfirmButton message="Hapus foto ini dari album?" className="rounded-full bg-black/60 p-1.5 text-white" aria-label="Hapus foto album">
                    <Trash2 className="size-3.5" />
                  </ConfirmButton>
                </form>
                <figcaption className="mt-1 truncate text-[11px] text-muted-foreground">{i.filename ?? "–"}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Detail album">
        <AlbumForm a={a} services={services} cities={cities} />
      </Panel>

      <Panel title="Hapus album" description="Album dan semua fotonya (termasuk file asli) dihapus permanen. Galeri booking klien tidak terpengaruh.">
        <form action={deleteAlbum.bind(null, a.id)}>
          <ConfirmButton message={`Hapus album "${a.title}" beserta ${a.items.length} foto?`} className="inline-flex h-9 items-center gap-2 rounded-md border border-destructive/40 px-3 text-sm font-medium text-destructive hover:bg-destructive/5">
            <Trash2 className="size-4" /> Hapus album
          </ConfirmButton>
        </form>
      </Panel>
    </AdminPage>
  );
}
