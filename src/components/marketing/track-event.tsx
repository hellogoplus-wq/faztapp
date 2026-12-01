"use client";

import { useEffect } from "react";
import { track, type TrackName } from "@/lib/track-client";

/** Kirim satu event marketing saat komponen tampil (mis. ViewContent di halaman kota, Lead setelah booking). */
export function TrackEvent({ event, params, eventId }: { event: TrackName; params?: Record<string, unknown>; eventId?: string }) {
  useEffect(() => {
    track(event, params, eventId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, eventId]);
  return null;
}
