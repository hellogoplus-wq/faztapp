import { PERMISSIONS, type Permission } from "@/lib/permissions";

export default function NoAccess({ searchParams }: { searchParams: { izin?: string } }) {
  const label = PERMISSIONS[searchParams.izin as Permission];
  return (
    <div className="stack">
      <h1>Tidak punya akses</h1>
      <p className="muted">
        Role kamu belum punya izin untuk halaman ini{label ? ` (${label})` : ""}. Minta Owner menambahkan izinnya di menu
        Tim &amp; Role.
      </p>
    </div>
  );
}
