import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { can, citiesFor, type Grant, type Permission } from "./permissions";

const COOKIE = "fazt_session";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 hari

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

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export async function login(email: string, password: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  // Tetap jalankan bcrypt saat user tidak ada supaya waktu respon sama.
  const ok = await bcrypt.compare(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !user.active || !ok) return false;
  const token = await new SignJWT({ sub: user.id })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("staff")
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
  return true;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  grants: Grant[];
  roleNames: string[];
};

export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "staff" });
    const user = await db.user.findUnique({
      where: { id: String(payload.sub) },
      include: { roles: { include: { role: true } } },
    });
    if (!user || !user.active) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      grants: user.roles.map((r) => ({ permissions: r.role.permissions, cityId: r.cityId })),
      roleNames: user.roles.map((r) => r.role.name),
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/admin/login");
  return u;
}

/** Lempar error jika user tidak punya izin (untuk server action & route). */
export async function requirePerm(perm: Permission, cityId?: string | null): Promise<SessionUser> {
  const u = await requireUser();
  if (!can(u.grants, perm, cityId)) throw new Error(`Tidak punya izin: ${perm}`);
  return u;
}

/** Untuk halaman: tanpa izin → halaman "Tidak punya akses" (pesan error tidak tampil di produksi). */
export async function requirePagePerm(perm: Permission, cityId?: string | null): Promise<SessionUser> {
  const u = await requireUser();
  if (!can(u.grants, perm, cityId)) redirect(`/admin/tanpa-akses?izin=${encodeURIComponent(perm)}`);
  return u;
}

/** Halaman awal setelah login: fotografer murni ke portal fotografer, tim lain ke panel admin. */
export function homeFor(u: SessionUser): string {
  const adminish = (["reports.view", "bookings.manage", "payments.manage", "catalog.manage", "users.manage"] as Permission[]).some(
    (p) => can(u.grants, p),
  );
  return adminish ? "/admin" : "/fotografer";
}

export function userCan(u: SessionUser, perm: Permission, cityId?: string | null) {
  return can(u.grants, perm, cityId);
}

/** Filter Prisma untuk membatasi data ke kota yang boleh diakses. */
export function cityScope(u: SessionUser, perm: Permission): { cityId?: { in: string[] } } {
  const c = citiesFor(u.grants, perm);
  return c === "all" ? {} : { cityId: { in: c } };
}
