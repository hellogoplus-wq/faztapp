"use client";

import { useEffect } from "react";

/** Simpan kode "ajak teman" dari link (?ref=KODE) supaya otomatis terisi di form booking. */
export function RefCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9-]{4,20}$/.test(ref)) {
      try {
        localStorage.setItem("fazt-ref", ref.toUpperCase());
      } catch {}
    }
  }, []);
  return null;
}
