import "server-only";
import { promises as fs, createReadStream, createWriteStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Upload } from "@aws-sdk/lib-storage";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

// Storage foto: "local" untuk dev/server tunggal, "s3" untuk penyedia S3-compatible mana pun
// (Cloudflare R2, Wasabi, Backblaze B2, AWS, penyedia lokal). Ganti penyedia = ganti .env saja.

export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Simpan file besar tanpa menampung semuanya di memori (mis. file RAW). */
  putStream(key: string, body: Readable, contentType: string): Promise<void>;
  get(key: string): Promise<Readable>;
  remove(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

class LocalStorage implements Storage {
  constructor(private root: string) {}
  private file(key: string) {
    const p = path.resolve(this.root, key);
    if (!p.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Key tidak valid");
    return p;
  }
  async put(key: string, body: Buffer) {
    const p = this.file(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, body);
  }
  async putStream(key: string, body: Readable) {
    const p = this.file(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    try {
      await pipeline(body, createWriteStream(p));
    } catch (e) {
      await fs.rm(p, { force: true });
      throw e;
    }
  }
  async get(key: string) {
    const p = this.file(key);
    await fs.access(p);
    return createReadStream(p);
  }
  async remove(key: string) {
    await fs.rm(this.file(key), { force: true });
  }
  async exists(key: string) {
    return fs.access(this.file(key)).then(() => true, () => false);
  }
}

export function s3Endpoint(): string | undefined {
  const raw = process.env.S3_ENDPOINT?.trim();
  if (!raw) return undefined;
  try {
    return new URL(raw).origin;
  } catch {
    return raw;
  }
}

class S3Storage implements Storage {
  private client: S3Client;
  constructor(private bucket: string) {
    this.client = new S3Client({
      // Dashboard R2 menampilkan ".../<bucket>": cukup ambil origin-nya (https://<akun>.r2.cloudflarestorage.com).
      endpoint: s3Endpoint(),
      region: process.env.S3_REGION || "auto",
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }
  async putStream(key: string, body: Readable, contentType: string) {
    // Multipart upload: potongan 8 MB, 2 paralel, memori tetap kecil walau file besar.
    await new Upload({ client: this.client, params: { Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }, partSize: 8 * 1024 * 1024, queueSize: 2 }).done();
  }
  async get(key: string) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return res.Body as Readable;
  }
  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
  async exists(key: string) {
    return this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key })).then(() => true, () => false);
  }
}

let instance: Storage | null = null;
export function storage(): Storage {
  if (instance) return instance;
  if (process.env.STORAGE_DRIVER === "s3") {
    if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET belum diisi");
    instance = new S3Storage(process.env.S3_BUCKET);
  } else {
    instance = new LocalStorage(process.env.STORAGE_DIR || "./storage");
  }
  return instance;
}
