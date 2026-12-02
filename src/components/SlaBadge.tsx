import { slaHoursFor, slaState } from "@/lib/schedule";
import { cn } from "@/lib/utils";

const TONE = {
  ok: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  bad: "bg-destructive/10 text-destructive",
  blue: "bg-primary/10 text-primary",
};

export function SlaBadge({ shotAt, publishedAt, days }: { shotAt: Date | null; publishedAt: Date | null; days?: number | null }) {
  const s = slaState(shotAt, publishedAt, new Date(), slaHoursFor(days));
  if (s.kind === "not_started") return <span className="text-muted-foreground">–</span>;
  const fmt = (h: number) => Math.abs(h).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  const [tone, text] =
    s.kind === "done"
      ? [s.onTime ? TONE.ok : TONE.bad, `${fmt(s.hours)} jam ${s.onTime ? "✓" : "✗"}`]
      : [s.level === "ok" ? TONE.blue : s.level === "warn" ? TONE.warn : TONE.bad, s.hoursLeft >= 0 ? `sisa ${fmt(s.hoursLeft)} jam` : `telat ${fmt(s.hoursLeft)} jam`];
  return (
    <span data-testid="sla" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", tone)}>
      {text}
    </span>
  );
}
