"use client";

import { useRef } from "react";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Input } from "@/components/ui/input";
import { Uploader } from "@/components/staff/uploader";

export function PortfolioUploader({ services, cities }: { services: { id: string; name: string }[]; cities: { id: string; name: string }[] }) {
  const svc = useRef<HTMLSelectElement>(null);
  const city = useRef<HTMLSelectElement>(null);
  const title = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="pf-service">Layanan (untuk filter)</Label>
          <NativeSelect id="pf-service" ref={svc} className="w-full">
            <NativeSelectOption value="">Tanpa kategori</NativeSelectOption>
            {services.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-city">Kota</Label>
          <NativeSelect id="pf-city" ref={city} className="w-full">
            <NativeSelectOption value="">Umum (semua kota)</NativeSelectOption>
            {cities.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-title">Keterangan (opsional)</Label>
          <Input id="pf-title" ref={title} placeholder="mis. Wisuda Unsrat 2026" />
        </div>
      </div>
      <Uploader
        endpoint="/api/admin/portfolio"
        title="Upload foto portfolio"
        hint="Foto terbaik yang sudah di-tone. Bisa pilih banyak sekaligus."
        fields={() => ({ serviceId: svc.current?.value ?? "", cityId: city.current?.value ?? "", title: title.current?.value ?? "" })}
      />
    </div>
  );
}
