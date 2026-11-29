"use client";

import { useFormState, useFormStatus } from "react-dom";
import { useState } from "react";
import { createBooking, type BookingFormState } from "./actions";

type Pkg = { id: string; name: string; price: number; maxPeople: number | null };
type Props = {
  citySlug: string;
  services: { name: string; packages: Pkg[] }[];
  addOns: { id: string; name: string; price: number }[];
  defaultPackageId?: string;
};

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn" type="submit" disabled={pending} style={{ width: "100%" }}>
      {pending ? "Mengirim…" : "Kirim booking"}
    </button>
  );
}

export function BookingForm({ citySlug, services, addOns, defaultPackageId }: Props) {
  const [state, action] = useFormState<BookingFormState, FormData>(createBooking, {});
  const all = services.flatMap((s) => s.packages);
  const [pkgId, setPkgId] = useState(
    all.some((p) => p.id === defaultPackageId) ? defaultPackageId! : all[0]?.id ?? "",
  );
  const [picked, setPicked] = useState<string[]>([]);
  const pkg = all.find((p) => p.id === pkgId);
  const est = (pkg?.price ?? 0) + addOns.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.price, 0);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="card">
      {state.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="citySlug" value={citySlug} />

      <div className="field">
        <label htmlFor="packageId">Paket</label>
        <select id="packageId" name="packageId" value={pkgId} onChange={(e) => setPkgId(e.target.value)} required>
          {services.map((s) => (
            <optgroup key={s.name} label={s.name}>
              {s.packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {rp(p.price)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="fields">
        <div className="field">
          <label htmlFor="date">Tanggal</label>
          <input id="date" name="date" type="date" min={today} required />
        </div>
        <div className="field">
          <label htmlFor="time">Jam mulai</label>
          <input id="time" name="time" type="time" step={900} required />
        </div>
      </div>

      <div className="field">
        <label htmlFor="location">Lokasi (satu lokasi per sesi)</label>
        <input id="location" name="location" placeholder="mis. Pantai Malalayang / rumah di Tikala" required />
      </div>

      <div className="field">
        <label htmlFor="people">Jumlah orang{pkg?.maxPeople ? ` (maks. ${pkg.maxPeople})` : ""}</label>
        <input id="people" name="people" type="number" min={1} max={pkg?.maxPeople ?? undefined} />
      </div>

      {addOns.length > 0 && (
        <div className="field">
          <label>Tambahan</label>
          {addOns.map((a) => (
            <label key={a.id} className="check">
              <input
                type="checkbox"
                name="addOnIds"
                value={a.id}
                checked={picked.includes(a.id)}
                onChange={(e) =>
                  setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))
                }
              />
              {a.name} (+{rp(a.price)})
            </label>
          ))}
        </div>
      )}

      <div className="fields">
        <div className="field">
          <label htmlFor="name">Nama</label>
          <input id="name" name="name" autoComplete="name" required />
        </div>
        <div className="field">
          <label htmlFor="phone">No. WhatsApp</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="08xx" required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="email">Email (opsional)</label>
        <input id="email" name="email" type="email" autoComplete="email" />
      </div>
      <div className="field">
        <label htmlFor="notes">Catatan (konsep, outfit, dll.)</label>
        <textarea id="notes" name="notes" rows={3} />
      </div>

      <p className="row spread">
        <span className="muted">Estimasi</span>
        <strong className="price">{rp(est)}</strong>
      </p>
      <Submit />
    </form>
  );
}
