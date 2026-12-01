"use client";

import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

const SOURCES = [
  ["instagram", "paid_social", "Instagram Ads"],
  ["facebook", "paid_social", "Facebook Ads"],
  ["tiktok", "paid_social", "TikTok Ads"],
  ["google", "cpc", "Google Ads"],
  ["instagram", "bio", "Link bio Instagram"],
  ["whatsapp", "broadcast", "Broadcast WhatsApp"],
  ["influencer", "endorse", "Influencer / endorse"],
  ["offline", "qr", "Brosur / QR offline"],
] as const;

/** Pembuat link kampanye ber-UTM supaya setiap booking tercatat sumbernya. */
export function LinkBuilder({ base, cities }: { base: string; cities: { slug: string; name: string }[] }) {
  const [page, setPage] = useState(cities[0] ? `/kota/${cities[0].slug}` : "/");
  const [src, setSrc] = useState(0);
  const [campaign, setCampaign] = useState("");
  const [content, setContent] = useState("");
  const url = useMemo(() => {
    const [s, m] = SOURCES[src];
    const q = new URLSearchParams({ utm_source: s, utm_medium: m, ...(campaign ? { utm_campaign: campaign.trim().toLowerCase().replace(/\s+/g, "-") } : {}), ...(content ? { utm_content: content.trim().toLowerCase().replace(/\s+/g, "-") } : {}) });
    return `${base}${page}?${q}`;
  }, [base, page, src, campaign, content]);
  return (
    <div className="space-y-3" data-testid="link-builder">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="lb-page">Halaman tujuan</Label>
          <NativeSelect id="lb-page" value={page} onChange={(e) => setPage(e.target.value)} className="w-full">
            <NativeSelectOption value="/">Beranda</NativeSelectOption>
            {cities.map((c) => <NativeSelectOption key={c.slug} value={`/kota/${c.slug}`}>Kota {c.name}</NativeSelectOption>)}
            <NativeSelectOption value="/promo">Promo</NativeSelectOption>
            <NativeSelectOption value="/portfolio">Portfolio</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lb-src">Saluran</Label>
          <NativeSelect id="lb-src" value={String(src)} onChange={(e) => setSrc(Number(e.target.value))} className="w-full">
            {SOURCES.map((s, i) => <NativeSelectOption key={s[2]} value={String(i)}>{s[2]}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lb-camp">Nama kampanye</Label>
          <Input id="lb-camp" value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="wisuda-desember" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lb-content">Varian iklan (opsional)</Label>
          <Input id="lb-content" value={content} onChange={(e) => setContent(e.target.value)} placeholder="video-a" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-3 py-2 text-xs" data-testid="utm-link">{url}</code>
        <button type="button" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success("Link disalin"))} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted">
          <Copy className="size-4" /> Salin
        </button>
      </div>
    </div>
  );
}
