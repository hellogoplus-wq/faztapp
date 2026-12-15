import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { can } from "@/lib/permissions";
import { currentUser } from "@/lib/auth";

/** PDF Panduan Fotografer (internal): hanya untuk staf yang sudah login. */
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.redirect(new URL(`/admin/login?next=${encodeURIComponent("/fotografer/panduan")}`, process.env.APP_URL || req.url));
  if (!can(me.grants, "gallery.manage")) return new NextResponse("Tidak punya akses", { status: 403 });
  const pdf = await readFile(path.join(process.cwd(), "src/assets/panduan-fotografer.pdf"));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="Panduan-Fotografer-Fazt.pdf"',
      "Cache-Control": "private, max-age=3600",
    },
  });
}
