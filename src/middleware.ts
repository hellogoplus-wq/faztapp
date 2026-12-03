import { NextResponse, type NextRequest } from "next/server";

// /en/..., /ko/..., /zh/... → halaman yang sama (rewrite) dengan header x-locale; tanpa awalan = Bahasa Indonesia.
export function middleware(req: NextRequest) {
  const m = /^\/(en|ko|zh)(\/.*)?$/.exec(req.nextUrl.pathname);
  const headers = new Headers(req.headers);
  headers.set("x-locale", m ? m[1] : "id");
  if (!m) return NextResponse.next({ request: { headers } });
  const url = req.nextUrl.clone();
  url.pathname = m[2] || "/";
  // Panel tim & portal fotografer hanya berbahasa Indonesia.
  if (/^\/(admin|fotografer)(\/|$)/.test(url.pathname)) return NextResponse.redirect(url);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  // Lewati aset, API, dan file statis.
  matcher: ["/((?!_next/|api/|icons/|globe/|favicon|sw\\.js|manifest|robots\\.txt|sitemap\\.xml|llms|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml|json|js|css)$).*)"],
};
