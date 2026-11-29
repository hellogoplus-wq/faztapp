"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Comment = { id: string; authorName: string; body: string; createdAt: string };
type Photo = {
  id: string;
  filename: string;
  width: number;
  height: number;
  loved: boolean;
  selected: boolean;
  comments: Comment[];
};
type Filter = "all" | "loved" | "selected";

export function GalleryClient({
  token,
  code,
  quota,
  photos: initial,
}: {
  token: string;
  code: string;
  quota: number | null;
  photos: Photo[];
}) {
  const [photos, setPhotos] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const base = `/api/g/${token}`;

  const shown = useMemo(
    () => photos.filter((p) => (filter === "loved" ? p.loved : filter === "selected" ? p.selected : true)),
    [photos, filter],
  );
  const lovedCount = photos.filter((p) => p.loved).length;
  const selectedCount = photos.filter((p) => p.selected).length;
  const idx = shown.findIndex((p) => p.id === openId);
  const open = idx >= 0 ? shown[idx] : null;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 3000);
  };

  async function toggle(p: Photo, field: "loved" | "selected") {
    const next = !p[field];
    setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, [field]: next } : x)));
    const res = await fetch(`${base}/p/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: next }),
    });
    if (!res.ok) {
      setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, [field]: !next } : x)));
      flash((await res.json().catch(() => ({}))).error ?? "Gagal menyimpan");
    }
  }

  async function comment(p: Photo, body: string) {
    const res = await fetch(`${base}/p/${p.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) return flash("Komentar gagal dikirim");
    const c = await res.json();
    setPhotos((all) =>
      all.map((x) => (x.id === p.id ? { ...x, comments: [...x.comments, { ...c, createdAt: c.createdAt }] } : x)),
    );
  }

  async function share(p: Photo) {
    const url = `${base}/p/${p.id}/web`;
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], p.filename.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: "Foto oleh @fazt.photo ⚡ Fazt jadinya, abadi kenangannya." });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    // Desktop / browser tanpa share file: unduh, lalu unggah manual ke Instagram.
    const a = document.createElement("a");
    a.href = `${base}/p/${p.id}/web?dl=1`;
    a.click();
    flash("Foto diunduh. Buka Instagram untuk mengunggahnya, tag @fazt.photo ya!");
  }

  const go = useCallback(
    (d: number) => {
      if (idx < 0 || shown.length === 0) return;
      setOpenId(shown[(idx + d + shown.length) % shown.length].id);
    },
    [idx, shown],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  return (
    <>
      <div className="gal-bar">
        <div className="wrap row spread">
          <div className="tabs" role="tablist">
            <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
              Semua ({photos.length})
            </button>
            <button className={filter === "loved" ? "on" : ""} onClick={() => setFilter("loved")}>
              ♥ Favorit ({lovedCount})
            </button>
            <button className={filter === "selected" ? "on" : ""} onClick={() => setFilter("selected")}>
              ✓ Dipilih ({selectedCount}
              {quota ? `/${quota}` : ""})
            </button>
          </div>
          <a className="btn small" href={`${base}/zip${filter === "all" ? "" : `?f=${filter}`}`}>
            ⬇ Download {filter === "all" ? "semua" : filter === "loved" ? "favorit" : "pilihan"} (ZIP)
          </a>
        </div>
      </div>

      <div className="wrap">
        {msg && (
          <div className="alert info" style={{ marginTop: 12 }}>
            {msg}
          </div>
        )}
        {shown.length === 0 ? (
          <p className="muted" style={{ padding: "32px 0" }}>
            {photos.length === 0 ? "Foto sedang diproses. Cek lagi sebentar ya." : "Belum ada foto di sini."}
          </p>
        ) : (
          <div className="masonry">
            {shown.map((p) => (
              <div key={p.id} className="tile" onClick={() => setOpenId(p.id)}>
                <img
                  src={`${base}/p/${p.id}/thumb`}
                  alt={p.filename}
                  width={p.width}
                  height={p.height}
                  loading="lazy"
                />
                <div className="marks">
                  {p.loved && <span style={{ color: "#c0233b" }}>♥</span>}
                  {p.selected && <span style={{ color: "#0200a9" }}>✓</span>}
                  {p.comments.length > 0 && <span>💬 {p.comments.length}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {open && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={open.filename}>
          <div className="stage">
            <img src={`${base}/p/${open.id}/web`} alt={open.filename} />
            <button className="nav prev" onClick={() => go(-1)} aria-label="Sebelumnya">
              ‹
            </button>
            <button className="nav next" onClick={() => go(1)} aria-label="Berikutnya">
              ›
            </button>
            <button className="close" onClick={() => setOpenId(null)} aria-label="Tutup">
              ×
            </button>
          </div>
          <div className="panel">
            <div className="row" style={{ marginBottom: 8 }}>
              <button className={`btn ghost small ${open.loved ? "on" : ""}`} onClick={() => toggle(open, "loved")}>
                ♥ {open.loved ? "Favorit" : "Love"}
              </button>
              <button
                className={`btn ghost small ${open.selected ? "on" : ""}`}
                onClick={() => toggle(open, "selected")}
              >
                ✓ {open.selected ? "Dipilih" : "Pilih"}
              </button>
              <a className="btn ghost small" href={`${base}/p/${open.id}/full?dl=1`}>
                ⬇ Download
              </a>
              <button className="btn ghost small" onClick={() => share(open)}>
                ↗ Share
              </button>
              <span className="muted" style={{ marginLeft: "auto", fontSize: 12 }}>
                {idx + 1}/{shown.length} · {code}
              </span>
            </div>
            {open.comments.map((c) => (
              <div key={c.id} className="comment">
                <strong>{c.authorName}</strong>: {c.body}
              </div>
            ))}
            <form
              className="row"
              style={{ marginTop: 8, flexWrap: "nowrap" }}
              onSubmit={(e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem("c") as HTMLInputElement;
                if (input.value.trim()) comment(open, input.value.trim());
                input.value = "";
              }}
            >
              <input name="c" placeholder="Tulis komentar (mis. tolong cerahkan sedikit)" maxLength={1000} />
              <button className="btn small" type="submit">
                Kirim
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
