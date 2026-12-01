import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm } from "@/components/action-form";
import { AdminPage } from "@/components/admin/page";
import { db } from "@/lib/db";
import { requirePagePerm } from "@/lib/auth";
import { rupiah } from "@/lib/pricing";
import { deleteClient } from "../../actions";

export const metadata = { title: "Klien" };
const short = (d: Date) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Makassar" });

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePagePerm("records.delete");
  const q = (await searchParams).q?.trim();
  const where = q
    ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q } }] }
    : {};
  const [clients, total, withAccount] = await Promise.all([
    db.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { bookings: { select: { startAt: true, paidAmount: true, status: true }, orderBy: { startAt: "desc" } } },
    }),
    db.client.count(),
    db.client.count({ where: { passwordHash: { not: null } } }),
  ]);

  return (
    <AdminPage title="Klien" description={`${total.toLocaleString("id-ID")} klien · ${withAccount.toLocaleString("id-ID")} punya akun login. Khusus Owner.`}>
      <form className="flex gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" placeholder="Cari nama, email, HP" defaultValue={q} className="h-9 pl-9" />
        </div>
      </form>
      <div className="overflow-x-auto rounded-2xl border">
        <Table data-testid="client-list">
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Klien</TableHead>
              <TableHead>Akun</TableHead>
              <TableHead className="text-right">Booking</TableHead>
              <TableHead className="text-right">Total bayar</TableHead>
              <TableHead>Sesi terakhir</TableHead>
              <TableHead>Bergabung</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">Tidak ada klien{q ? ` untuk "${q}"` : ""}.</TableCell>
              </TableRow>
            )}
            {clients.map((c) => {
              const active = c.bookings.filter((b) => b.status !== "CANCELLED");
              const paid = c.bookings.reduce((s, b) => s + b.paidAmount, 0);
              const last = active[0]?.startAt;
              return (
                <TableRow key={c.id} data-testid="client-row">
                  <TableCell>
                    <Link href={`/admin/bookings?q=${encodeURIComponent(c.email ?? c.phone)}`} className="font-medium hover:underline">{c.name}</Link>
                    <p className="max-w-64 truncate text-xs text-muted-foreground">{[c.email, c.phone !== "-" ? c.phone : null].filter(Boolean).join(" · ")}</p>
                  </TableCell>
                  <TableCell>{c.passwordHash ? <Badge variant="secondary">Akun</Badge> : <span className="text-xs text-muted-foreground">Tamu</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">{active.length}</TableCell>
                  <TableCell className="text-right tabular-nums">{paid ? rupiah(paid) : "–"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{last ? short(last) : "–"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{short(c.createdAt)}</TableCell>
                  <TableCell>
                    <ActionForm
                      action={deleteClient}
                      submitLabel="Hapus"
                      submitVariant="destructive"
                      submitSize="sm"
                      confirmText={`Hapus akun ${c.name}? Login & data pribadinya dihapus permanen. Booking yang sudah dibayar tetap disimpan tanpa nama; booking lain ikut terhapus.`}
                    >
                      <input type="hidden" name="id" value={c.id} />
                    </ActionForm>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {clients.length === 200 && <p className="text-sm text-muted-foreground">Menampilkan 200 klien terbaru. Gunakan pencarian untuk klien lain.</p>}
    </AdminPage>
  );
}
