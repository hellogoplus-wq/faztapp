import { NextResponse, type NextRequest } from "next/server";

// /en/..., /ko/..., /zh/... → halaman yang sama (rewrite) dengan header x-locale; tanpa awalan = Bahasa Indonesia.
/** Satu domain resmi: www ↔ tanpa www dan http → https dialihkan permanen (hindari "Duplicate" di Search Console). */
function canonicalHost(req: NextRequest) {
  const app = process.env.APP_URL;
  if (!app) return null;
  let target: URL;
  try {
    target = new URL(app);
  } catch {
    return null;
  }
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const want = target.hostname.toLowerCase();
  const proto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  // Hanya varian www dari domain yang sama (aman: tidak mengalihkan domain lain / health check internal).
  const wwwVariant = host === `www.${want}` || want === `www.${host}`;
  const httpOnSameHost = host === want && proto === "http" && target.protocol === "https:";
  if (!wwwVariant && !httpOnSameHost) return null;
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, target.origin);
  return NextResponse.redirect(url, 308);
}

export function middleware(req: NextRequest) {
  const canon = canonicalHost(req);
  if (canon) return canon;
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
