import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";

// Login klien: terpisah dari login tim (cookie dan audience berbeda).
const COOKIE = "fazt_client";
const MAX_AGE = 60 * 60 * 24 * 60; // 60 hari: klien jarang login, galeri dibuka berbulan-bulan kemudian
const AUD = "client";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET belum diisi (min. 32 karakter)");
  return new TextEncoder().encode(s);
}

let dummy: string | null = null;
async function dummyHash() {
  dummy ??= await bcrypt.hash("dummy-password-for-timing", 12);
  return dummy;
}

export const normEmail = (e: string) => e.toLowerCase().trim();

export async function startClientSession(clientId: string) {
  const token = await new SignJWT({ sub: clientId })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUD)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  await db.client.update({ where: { id: clientId }, data: { lastLoginAt: new Date() } });
}

export async function clientLogin(email: string, password: string): Promise<boolean> {
  const client = await db.client.findUnique({ where: { email: normEmail(email) } });
  const ok = await bcrypt.compare(password, client?.passwordHash ?? (await dummyHash()));
  if (!client || !client.passwordHash || !ok) return false;
  await startClientSession(client.id);
  return true;
}

export async function clientLogout() {
  (await cookies()).delete(COOKIE);
}

export type SessionClient = { id: string; name: string; email: string; phone: string };

export async function currentClient(): Promise<SessionClient | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: AUD });
    const c = await db.client.findUnique({ where: { id: String(payload.sub) } });
    if (!c || !c.email || !c.passwordHash) return null;
    return { id: c.id, name: c.name, email: c.email, phone: c.phone };
  } catch {
    return null;
  }
}

export async function requireClient(next = "/akun"): Promise<SessionClient> {
  const c = await currentClient();
  if (!c) redirect(`/masuk?next=${encodeURIComponent(next)}`);
  return c;
}

export function hashClientPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
