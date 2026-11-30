import { ShieldAlert } from "lucide-react";
import { AdminPage } from "@/components/admin/page";
import { PERMISSIONS, type Permission } from "@/lib/permissions";

export default async function NoAccess({ searchParams }: { searchParams: Promise<{ izin?: string }> }) {
  const { izin } = await searchParams;
  const label = PERMISSIONS[izin as Permission];
  return (
    <AdminPage title="Tidak punya akses">
      <div className="flex items-start gap-4 rounded-2xl border p-6">
        <ShieldAlert className="size-6 shrink-0 text-destructive" />
        <p className="text-sm text-muted-foreground">
          Role kamu belum punya izin untuk halaman ini{label ? ` (${label})` : ""}. Minta Owner menambahkan izinnya di menu Tim &amp; Role.
        </p>
      </div>
    </AdminPage>
  );
}
