import type { CalEvent } from "./ics";

type B = { id: string; code: string; startAt: Date; endAt: Date; location: string; city: { name: string }; package: { name: string; service: { name: string } } };

export function bookingEvent(b: B): CalEvent {
  const url = `${process.env.APP_URL ?? ""}/b/${b.code}`;
  return {
    uid: `${b.id}@fazt.photo`,
    title: `Sesi foto Fazt ${b.city.name} · ${b.package.service.name}`,
    start: b.startAt,
    end: b.endAt,
    location: b.location,
    description: `Kode booking ${b.code} · ${b.package.service.name} ${b.package.name}. Buka halaman booking untuk QR check-in.`,
    url,
  };
}
