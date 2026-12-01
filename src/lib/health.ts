import "server-only";
import { statfs } from "node:fs/promises";
import { db } from "./db";
import { emailStatus, verifySmtp } from "./email";
import { storage } from "./storage";

// Status sistem untuk owner: database, email (SMTP), storage (online + kapasitas).

export type Check = { ok: boolean; label: string; detail: string; ms?: number };
const GB = 1024 ** 3;
const timed = async <T,>(fn: () => Promise<T>) => {
  const t = Date.now();
  const v = await fn();
  return { v, ms: Date.now() - t };
};
export const fmtBytes = (n: number) =>
  n >= GB ? `${(n / GB).toFixed(n >= 100 * GB ? 0 : 1)} GB` : n >= 1024 ** 2 ? `${Math.round(n / 1024 ** 2)} MB` : `${Math.round(n / 1024)} KB`;

async function databaseCheck(): Promise<Check & { sizeBytes?: number }> {
  try {
    const { v, ms } = await timed(() => db.$queryRaw<{ size: bigint }[]>`select pg_database_size(current_database()) as size`);
    const size = Number(v[0]?.size ?? 0);
    return { ok: true, label: "Online", detail: `Ukuran ${fmtBytes(size)} · respons ${ms} ms`, ms, sizeBytes: size };
  } catch (e) {
    return { ok: false, label: "Gagal", detail: (e as Error).message.slice(0, 160) };
  }
}

async function emailCheck(): Promise<Check & { failed24h: number; sent24h: number }> {
  const st = emailStatus();
  const since = new Date(Date.now() - 86_400_000);
  const [sent24h, failed24h] = await Promise.all([
    db.emailLog.count({ where: { status: "SENT", createdAt: { gte: since } } }).catch(() => 0),
    db.emailLog.count({ where: { status: "FAILED", createdAt: { gte: since } } }).catch(() => 0),
  ]);
  const stats = `${sent24h} terkirim, ${failed24h} gagal (24 jam)`;
  if (st.mode === "off") return { ok: false, label: "Belum diatur", detail: "Isi SMTP_HOST, SMTP_USER, SMTP_PASS di Coolify", sent24h, failed24h };
  if (st.mode === "log") return { ok: true, label: "Mode uji", detail: `Email hanya dicatat (EMAIL_TRANSPORT=log) · ${stats}`, sent24h, failed24h };
  const { v, ms } = await timed(() => verifySmtp(10000));
  return v.ok
    ? { ok: true, label: "Aktif", detail: `${st.host}:${st.port} · login OK · ${stats}`, ms, sent24h, failed24h }
    : {
        ok: false,
        label: /timeout|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(v.error ?? "") ? "Tidak tersambung" : "Gagal login",
        detail: `${st.host}:${st.port} · ${/timeout/i.test(v.error ?? "") ? "server tidak menjawab dalam 10 detik (coba port 465)" : v.error}`,
        ms,
        sent24h,
        failed24h,
      };
}

type StorageCheck = Check & { driver: string; usedBytes: number; photos: number; totalBytes?: number; freeBytes?: number; quotaBytes?: number };
async function storageCheck(): Promise<StorageCheck> {
  const driver = process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
  const [p, r] = await Promise.all([
    db.photo.aggregate({ _sum: { bytes: true }, _count: { _all: true } }),
    db.rawFile.aggregate({ _sum: { bytes: true } }),
  ]);
  const usedBytes = (p._sum.bytes ?? 0) + (r._sum.bytes ?? 0);
  const base = { driver, usedBytes, photos: p._count._all };
  const quotaGb = Number(process.env.STORAGE_QUOTA_GB || 0);
  let disk: { totalBytes?: number; freeBytes?: number } = {};
  if (driver === "local") {
    try {
      const s = await statfs(process.env.STORAGE_DIR || "./storage");
      disk = { totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize };
    } catch {}
  }
  const where = driver === "s3" ? `${process.env.S3_BUCKET} (S3/R2)` : "disk server";
  try {
    const key = `_health/probe-${process.pid}.txt`;
    const { ms } = await timed(async () => {
      await storage().put(key, Buffer.from(new Date().toISOString()), "text/plain");
      if (!(await storage().exists(key))) throw new Error("file uji tidak terbaca kembali");
      await storage().remove(key);
    });
    return { ok: true, label: "Online", detail: `${where} · tulis/baca OK · ${ms} ms`, ms, ...base, ...disk, quotaBytes: quotaGb ? quotaGb * GB : undefined };
  } catch (e) {
    return { ok: false, label: "Gagal", detail: `${where} · ${(e as Error).message.slice(0, 140)}`, ...base, ...disk, quotaBytes: quotaGb ? quotaGb * GB : undefined };
  }
}

export async function systemHealth() {
  const [database, email, store] = await Promise.all([databaseCheck(), emailCheck(), storageCheck()]);
  return { database, email, storage: store, checkedAt: new Date() };
}
