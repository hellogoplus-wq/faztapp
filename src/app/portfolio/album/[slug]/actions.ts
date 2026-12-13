"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { albumTryAllowed, albumTryFailed, albumTryReset, grantAlbumDownload } from "@/lib/album";
import { getI18n } from "@/i18n/server";

/** Cek password album; benar → cookie akses download 7 hari. */
export async function unlockAlbum(albumId: string, _prev: { error?: string; ok?: boolean } | null, f: FormData) {
  const { t } = await getI18n();
  const album = await db.portfolioAlbum.findFirst({ where: { id: albumId, active: true }, select: { id: true, downloadHash: true } });
  if (!album?.downloadHash) return { error: t("album.dlWrong") };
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
