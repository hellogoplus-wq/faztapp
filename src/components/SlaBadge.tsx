import { slaState } from "@/lib/schedule";

export function SlaBadge({ shotAt, publishedAt }: { shotAt: Date | null; publishedAt: Date | null }) {
  const s = slaState(shotAt, publishedAt);
  if (s.kind === "not_started") return <span className="muted">–</span>;
  if (s.kind === "done") {
    return (
      <span className={`badge ${s.onTime ? "ok" : "bad"}`}>
        {s.hours.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jam {s.onTime ? "✓" : "✗"}
      </span>
    );
  }
  const tone = s.level === "ok" ? "blue" : s.level === "warn" ? "warn" : "bad";
  const h = Math.abs(s.hoursLeft).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return <span className={`badge ${tone}`}>{s.hoursLeft >= 0 ? `sisa ${h} jam` : `telat ${h} jam`}</span>;
}
