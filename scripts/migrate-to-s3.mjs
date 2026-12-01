// Pindahkan semua file storage lokal (/app/storage) ke S3/R2. Aman diulang: file yang sudah ada di bucket dilewati.
//
// Di Terminal container Coolify (env S3_* sudah diisi, STORAGE_DRIVER masih "local"):
//   node scripts/migrate-to-s3.mjs --dry-run     # lihat dulu jumlah file
//   node scripts/migrate-to-s3.mjs               # salin
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const dry = process.argv.includes("--dry-run");
const root = path.resolve(process.env.STORAGE_DIR || "./storage");
const bucket = process.env.S3_BUCKET;
const raw = process.env.S3_ENDPOINT?.trim();
if (!bucket || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
  console.error("Isi dulu S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (dan S3_ENDPOINT untuk R2).");
  process.exit(1);
}
const endpoint = raw ? (() => { try { return new URL(raw).origin; } catch { return raw; } })() : undefined;
const s3 = new S3Client({
  endpoint,
  region: process.env.S3_REGION || "auto",
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
});

const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf" };
async function* walk(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

let total = 0, copied = 0, skipped = 0, failed = 0, bytes = 0;
const start = Date.now();
for await (const file of walk(root)) {
  total++;
  const key = path.relative(root, file).split(path.sep).join("/");
  const size = (await fs.stat(file)).size;
  if (dry) {
    bytes += size;
    continue;
  }
  try {
    const exists = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key })).then(() => true, () => false);
    if (exists) {
      skipped++;
      continue;
    }
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: createReadStream(file), ContentLength: size, ContentType: TYPES[path.extname(key).toLowerCase()] ?? "application/octet-stream" }));
    copied++;
    bytes += size;
    if (copied % 50 === 0) console.log(`… ${copied} file disalin (${(bytes / 1e9).toFixed(2)} GB)`);
  } catch (e) {
    failed++;
    console.error(`GAGAL ${key}: ${e.message}`);
  }
}
const mb = (bytes / 1e6).toFixed(1);
if (dry) console.log(`[dry-run] ${total} file, ${mb} MB di ${root} akan disalin ke bucket ${bucket}.`);
else console.log(`Selesai dalam ${Math.round((Date.now() - start) / 1000)} dtk: ${copied} disalin (${mb} MB), ${skipped} sudah ada, ${failed} gagal, dari ${total} file.`);
process.exit(failed ? 1 : 0);
