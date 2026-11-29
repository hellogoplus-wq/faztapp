"use client";

export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const forbidden = error.message?.startsWith("Tidak punya izin");
  return (
    <div className="stack">
      <h1>{forbidden ? "Tidak punya akses" : "Terjadi kesalahan"}</h1>
      <p className="muted">
        {forbidden
          ? "Role kamu belum punya izin untuk halaman ini. Minta Owner menambahkan izinnya di menu Tim & Role."
          : "Coba muat ulang. Jika masih terjadi, kabari Owner."}
      </p>
      {!forbidden && (
        <button className="btn" onClick={reset}>
          Coba lagi
        </button>
      )}
    </div>
  );
}
