// Penjadwal ringan di dalam server (satu instance di Coolify): tiap 30 menit panggil endpoint cron internal.
// Lewat HTTP supaya logika tetap berjalan di konteks route handler biasa.
import { createHmac } from "crypto";

export function startCron() {
  if (process.env.DISABLE_INTERNAL_CRON) return;
  const secret = process.env.CRON_SECRET || (process.env.SESSION_SECRET ? createHmac("sha256", process.env.SESSION_SECRET).update("fazt-cron").digest("hex") : "");
  if (!secret) return;
  const port = process.env.PORT || "3000";
  const every = Math.max(1, Number(process.env.CRON_INTERVAL_MIN || 30)) * 60_000;
  const tick = async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/cron/balance`, { method: "POST", headers: { "x-cron-key": secret } });
      if (!r.ok) console.error("[cron] balance", r.status);
    } catch (e) {
      console.error("[cron] balance", (e as Error).message);
    }
  };
  setTimeout(tick, 60_000).unref?.();
  setInterval(tick, every).unref?.();
}
