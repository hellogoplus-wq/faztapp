import Link from "next/link";
import dots from "@/lib/indonesia-dots.json";

// Peta titik Indonesia (proyeksi equirectangular). Titik kota bisa diklik → halaman kota.
const W0 = 94, W1 = 142, N = 7, S = -11.6;
const K = 20; // px per derajat
const x = (lon: number) => (lon - W0) * K;
const y = (lat: number) => (N - lat) * K;

export function IndonesiaMap({ cities, current, fromWord = "mulai", linkPrefix = "/kota" }: { cities: { slug: string; name: string; lat: number | null; lng: number | null; from?: number | null; overseas?: boolean }[]; current?: string; fromWord?: string; linkPrefix?: string }) {
  // Hanya kota di Indonesia (Singapura dll. berada di dalam bingkai peta tapi bukan wilayah layanan domestik).
  const pts = cities.filter((c) => !c.overseas && c.lat != null && c.lng != null && c.lng! >= W0 && c.lng! <= W1 && c.lat! <= N && c.lat! >= S);
  const r = (dots.step * K) / 2.6;
  return (
    <figure className="relative" data-testid="indonesia-map">
      <svg viewBox={`0 0 ${(W1 - W0) * K} ${(N - S) * K}`} className="h-auto w-full" role="img" aria-label={`Peta kota Fazt Photo di Indonesia: ${pts.map((c) => c.name).join(", ")}`}>
        <g className="fill-primary/15">
          {(dots.dots as [number, number][]).map(([lon, lat]) => (
            <circle key={`${lon},${lat}`} cx={x(lon)} cy={y(lat)} r={r} />
          ))}
        </g>
        {/* Denyut titik (dekorasi, tidak bisa diklik) */}
        <g className="pointer-events-none" aria-hidden>
          {pts.map((c) => (
            <circle key={c.slug} cx={x(c.lng!)} cy={y(c.lat!)} r={22} className="fill-primary/20 motion-safe:animate-ping [transform-box:fill-box] [transform-origin:center]" />
          ))}
        </g>
        {pts.map((c) => {
          const cx = x(c.lng!), cy = y(c.lat!);
          const active = c.slug === current;
          // Label tidak keluar peta: geser ke dalam di tepi, taruh di bawah titik bila terlalu ke atas.
          const lx = Math.min(Math.max(cx, 95), (W1 - W0) * K - 95);
          const below = cy < 90;
          const ly = below ? cy + 22 : cy - 74;
          return (
            <Link key={c.slug} href={`${linkPrefix}/${c.slug}`} aria-label={`Fotografer ${c.name}`} className="group" data-testid="map-city">
              <circle cx={cx} cy={cy} r={active ? 13 : 10} className="fill-primary stroke-white transition-all group-hover:fill-amber-500" strokeWidth={4} />
              <g className="pointer-events-none opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <rect x={lx - 90} y={ly} width={180} height={c.from ? 56 : 40} rx={14} className="fill-foreground" />
                <text x={lx} y={ly + 28} textAnchor="middle" className="fill-background text-[22px] font-bold">{c.name}</text>
                {c.from && <text x={lx} y={ly + 50} textAnchor="middle" className="fill-background/80 text-[16px]">{fromWord} Rp{(c.from / 1000).toLocaleString("id-ID")}k</text>}
              </g>
            </Link>
          );
        })}
      </svg>
      <figcaption className="sr-only">Klik titik kota untuk melihat harga dan booking fotografer di kota tersebut.</figcaption>
    </figure>
  );
}
