"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { albumTryAllowed, albumTryFailed, albumTryReset, canViewAlbum, grantAlbumDownload, grantAlbumView } from "@/lib/album";
import { getI18n } from "@/i18n/server";

/** Cek password album; benar → cookie akses download 7 hari. */
export async function unlockAlbum(albumId: string, _prev: { error?: string; ok?: boolean } | null, f: FormData) {
  const { t } = await getI18n();
  const album = await db.portfolioAlbum.findFirst({ where: { id: albumId, active: true }, select: { id: true, downloadHash: true, viewHash: true } });
  if (!album?.downloadHash || !(await canViewAlbum(album))) return { error: t("album.dlWrong") };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "?";
  const key = `${ip}:${album.id}`;
  if (!albumTryAllowed(key)) return { error: t("album.dlTooMany") };
  const pw = String(f.get("password") ?? "").slice(0, 200);
  if (!pw || !(await bcrypt.compare(pw, album.downloadHash))) {
    albumTryFailed(key);
    return { error: t("album.dlWrong") };
  }
  albumTryReset(key);
  await grantAlbumDownload(album.id, album.downloadHash);
  return { ok: true };
}

/** Album internal: cek password lihat; benar → cookie akses lihat 7 hari. */
export async function unlockAlbumView(albumId: string, _prev: { error?: string; ok?: boolean } | null, f: FormData) {
  const { t } = await getI18n();
  const album = await db.portfolioAlbum.findFirst({ where: { id: albumId, active: true }, select: { id: true, viewHash: true } });
  if (!album?.viewHash) return { ok: true };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "?";
  const key = `v:${ip}:${album.id}`;
  if (!albumTryAllowed(key)) return { error: t("album.dlTooMany") };
  const pw = String(f.get("password") ?? "").slice(0, 200);
  if (!pw || !(await bcrypt.compare(pw, album.viewHash))) {
    albumTryFailed(key);
    return { error: t("album.dlWrong") };
  }
  albumTryReset(key);
  await grantAlbumView(album.id, album.viewHash);
  return { ok: true };
}
