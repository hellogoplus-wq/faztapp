import { db } from "@/lib/db";
import { currentUser, userCan } from "@/lib/auth";
import { loadPair } from "@/lib/lut-fit";
import { calibrate } from "@/lib/presets";
import { audit } from "@/lib/util";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_FILE = 40 * 1024 * 1024;

// Buat preset dari pasangan foto (sebelum → sesudah Lightroom), atau tambah pasangan ke preset yang ada.
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || !userCan(u, "gallery.publish")) return Response.json({ error: "Tidak punya izin" }, { status: 403 });
  const f = await req.formData().catch(() => null);
  if (!f) return Response.json({ error: "Form tidak valid" }, { status: 400 });
  const presetId = String(f.get("presetId") ?? "") || undefined;
  if (presetId && !(await db.colorPreset.findUnique({ where: { id: presetId } }))) return Response.json({ error: "Preset tidak ditemukan" }, { status: 404 });

  const newPairs: { name: string; pair: Awaited<ReturnType<typeof loadPair>> }[] = [];
  for (let i = 0; i < 12; i++) {
    const b = f.get(`before_${i}`);
    const a = f.get(`after_${i}`);
    if (!(b instanceof File) && !(a instanceof File)) continue;
    if (!(b instanceof File) || !(a instanceof File) || !b.size || !a.size) return Response.json({ error: `Pasangan ${i + 1}: pilih foto sebelum DAN sesudah` }, { status: 400 });
    if (b.size > MAX_FILE || a.size > MAX_FILE) return Response.json({ error: `Pasangan ${i + 1}: file maksimal 40 MB (export 2048 px sudah cukup)` }, { status: 413 });
    try {
      newPairs.push({ name: b.name, pair: await loadPair(Buffer.from(await b.arrayBuffer()), Buffer.from(await a.arrayBuffer())) });
    } catch (e) {
      return Response.json({ error: `Pasangan ${i + 1}: ${(e as Error).message}` }, { status: 400 });
    }
  }
  if (!newPairs.length) return Response.json({ error: "Tambahkan minimal 1 pasangan foto" }, { status: 400 });

  let create;
  if (!presetId) {
    const name = String(f.get("name") ?? "").trim();
    if (!name) return Response.json({ error: "Isi nama preset" }, { status: 400 });
    const sourceType = String(f.get("sourceType") ?? "LR_EXPORT") === "CAMERA_JPG" ? "CAMERA_JPG" : "LR_EXPORT";
    create = { name: name.slice(0, 80), sourceType, serviceId: String(f.get("serviceId") ?? "") || null, isDefault: f.get("isDefault") === "on", strength: 100 };
  }
  try {
    const r = await calibrate({ presetId, create, newPairs });
    await audit(u.id, presetId ? "preset.calibrate_add" : "preset.calibrate", "ColorPreset", r.preset.id, { pairs: newPairs.length, fitScore: r.fitScore });
    return Response.json({ id: r.preset.id, fitScore: r.fitScore, scores: r.scores, coverage: r.coverage });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
