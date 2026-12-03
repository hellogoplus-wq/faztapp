"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, Gift, Loader2, MapPin, PencilLine, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/form";
import type { Globe } from "./globe-scene";
import { useI18n } from "@/i18n/client";
import { LOCALE_META } from "@/i18n/config";

type Recipient = { city: string; lat: number; lng: number };
type Initial = { rating: number; message: string; isPublic: boolean; sentAt: string } | null;
type Submit = (input: { code: string; rating: number; message: string; isPublic: boolean }) => Promise<FormState>;
type Phase = "idle" | "sending" | "done";

const EASE = [0.23, 1, 0.32, 1] as const;
const STAGE_H = 600;
const IDLE_TILT = 0.28;

/** Pesawat kertas (menghadap ke kanan, sudut 0). */
function PaperPlane({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <path d="M2 19.5 38 4 26 36l-7.5-11.5z" fill="#fff" />
      <path d="M38 4 18.5 24.5 16 33l4.6-6.9" fill="#c9d3ff" />
      <path d="M2 19.5 38 4 18.5 24.5" fill="none" stroke="#0200A9" strokeOpacity=".25" strokeWidth=".8" strokeLinejoin="round" />
    </svg>
  );
}

function Stars({ value, onChange, size = "size-7", readOnly }: { value: number; onChange?: (n: number) => void; size?: string; readOnly?: boolean }) {
  const { t } = useI18n();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div role={readOnly ? undefined : "radiogroup"} aria-label={t("rv.rating")} className="flex gap-0.5" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) =>
        readOnly ? (
          <Star key={n} className={cn(size, n <= value ? "fill-amber-400 text-amber-400" : "text-neutral-300")} />
        ) : (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={t("rv.stars", { n })}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange?.(n)}
            className="rounded-md p-0.5 outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-[#0200A9]"
          >
            <Star className={cn(size, "transition-colors", n <= shown ? "fill-amber-400 text-amber-400" : "text-neutral-300")} />
          </button>
        ),
      )}
    </div>
  );
}


/**
 * Review sebagai kartu pos: setelah dikirim, kartu dilipat jadi pesawat kertas dan terbang
 * ke globe, mendarat tepat di kota Fazt tempat sesi dilakukan.
 */
export function ReviewPostcard({
  code,
  recipient,
  initial,
  submit,
  clientName,
  reward,
}: {
  code: string;
  recipient: Recipient;
  initial: Initial;
  submit: Submit;
  clientName: string;
  reward?: { code: string; label: string; until: string } | null;
}) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const { t, locale } = useI18n();
  const fieldId = useId();
  const [phase, setPhase] = useState<Phase>(initial ? "done" : "idle");
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [message, setMessage] = useState(initial?.message ?? "");
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? true);
  const [sentAt, setSentAt] = useState(initial?.sentAt ?? "");
  const [pin, setPin] = useState<{ x: number; y: number } | null>(null);
  const [card, setCard] = useState<{ text: string; rating: number } | null>(null);

  const stage = useRef<HTMLDivElement>(null);
  const glHost = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const postcard = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const globe = useRef<Globe | null>(null);
  const rot = useRef({ rx: IDLE_TILT, ry: -2.2, spinning: true });
  const dims = useRef({ W: 0, H: STAGE_H, cx: 0, cy: 0, R: 0 });
  const visible = useRef(true);

  const placePin = useCallback(() => {
    const g = globe.current;
    if (!g) return;
    const p = g.screenOf(recipient.lat, recipient.lng);
    setPin(p.visible ? { x: p.x, y: p.y } : null);
  }, [recipient.lat, recipient.lng]);

  // Siapkan globe (three.js dimuat hanya di browser).
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    (async () => {
      const { createGlobe, facingRotation } = await import("./globe-scene");
      if (cancelled || !glHost.current || !stage.current) return;
      const g = createGlobe("/globe/land.png", () => g?.render());
      if (!g) return;
      globe.current = g;
      g.canvas.style.width = "100%";
      g.canvas.style.height = "100%";
      g.canvas.style.display = "block";
      glHost.current.appendChild(g.canvas);
      if (initial) {
        const f = facingRotation(recipient.lat, recipient.lng);
        rot.current = { rx: f.rx, ry: f.ry, spinning: false };
      }
      const layout = () => {
        const W = stage.current!.offsetWidth;
        const R = Math.min(W * 0.36, 165);
        dims.current = { W, H: STAGE_H, cx: W / 2, cy: 205, R };
        g.resize(W, STAGE_H, W / 2, 205, R);
        g.setRotation(rot.current.rx, rot.current.ry);
        g.render();
        if (!rot.current.spinning) placePin();
      };
      layout();
      ro = new ResizeObserver(layout);
      ro.observe(stage.current);
      io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting));
      io.observe(stage.current);
      let last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (visible.current && rot.current.spinning && !reduce) {
          rot.current.ry += 0.16 * dt;
          g.setRotation(rot.current.rx, rot.current.ry);
          g.render();
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      globe.current?.dispose();
      globe.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rel = (el: Element) => {
    const s = stage.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  };

  async function fly(text: string, stars: number, request: Promise<FormState>) {
    const g = globe.current;
    const { facingRotation } = await import("./globe-scene");
    const target = facingRotation(recipient.lat, recipient.lng);
    const f = rel(field.current!);
    setCard({ text, rating: stars });
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const pc = postcard.current!;
    const pw = Math.min(f.w, 280);
    const ph = pw * 0.64;
    const x0 = f.x + f.w / 2 - pw / 2;
    const y0 = f.y - ph * 0.35;
    Object.assign(pc.style, { width: `${pw}px`, height: `${ph}px`, left: `${x0}px`, top: `${y0}px`, display: "block" });

    // 1) Kartu pos keluar dari kotak tulisan, lalu terlipat.
    await animate(pc, { opacity: [0, 1], y: [30, -70], scale: [0.92, 1], rotate: [0, -3] }, { duration: 0.55, ease: EASE });
    const res = await request; // tunggu server sebelum benar-benar terbang
    if (res.error) {
      await animate(pc, { opacity: 0, y: 0, scale: 0.9 }, { duration: 0.25 });
      pc.style.display = "none";
      setCard(null);
      return res;
    }
    await animate(pc, { rotateX: [0, 72], scaleY: [1, 0.25], scaleX: [1, 0.45], opacity: [1, 0] }, { duration: 0.45, ease: [0.65, 0, 0.35, 1] });
    pc.style.display = "none";

    // 2) Pesawat kertas terbang ke kota tujuan di globe, globe berputar membawa kota ke depan.
    const start = { x: x0 + pw / 2, y: y0 - 70 + ph / 2 };
    const startRot = { ...rot.current };
    rot.current.spinning = false;
    const two = Math.PI * 2;
    const dRy = ((((target.ry - startRot.ry) % two) + two) % two) + two;
    const end = g ? g.screenOf(recipient.lat, recipient.lng, target.rx, target.ry) : { x: dims.current.cx, y: dims.current.cy };
    const { W } = dims.current;
    const side = start.x < W / 2 ? 1 : -1;
    const c = { x: Math.max(30, Math.min(W - 30, start.x + side * W * 0.42)), y: Math.max(24, Math.min(start.y, end.y) - 150) };
    const path = `M${start.x},${start.y} Q${c.x},${c.y} ${end.x},${end.y}`;
    const tr = trail.current!;
    tr.setAttribute("d", path);
    const len = tr.getTotalLength();
    tr.style.strokeDasharray = `${len}`;
    tr.style.strokeDashoffset = `${len}`;
    tr.style.opacity = "1";
    const pl = plane.current!;
    pl.style.display = "block";
    const at = (t: number) => ({
      x: (1 - t) ** 2 * start.x + 2 * (1 - t) * t * c.x + t ** 2 * end.x,
      y: (1 - t) ** 2 * start.y + 2 * (1 - t) * t * c.y + t ** 2 * end.y,
    });
    await animate(0, 1, {
      duration: 1.9,
      ease: [0.45, 0.05, 0.25, 1],
      onUpdate: (t) => {
        const p = at(t);
        const q = at(Math.min(1, t + 0.01));
        const angle = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
        const scale = t < 0.12 ? 0.4 + (t / 0.12) * 0.6 : t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.75 : 1;
        pl.style.transform = `translate(${p.x - 18}px, ${p.y - 18}px) rotate(${angle}deg) scale(${scale})`;
        pl.style.opacity = String(t > 0.96 ? (1 - t) / 0.04 : 1);
        tr.style.strokeDashoffset = `${len * (1 - t)}`;
        const k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        rot.current.rx = startRot.rx + (target.rx - startRot.rx) * k;
        rot.current.ry = startRot.ry + dRy * k;
        g?.setRotation(rot.current.rx, rot.current.ry);
        g?.render();
      },
    });
    pl.style.display = "none";
    rot.current = { rx: target.rx, ry: startRot.ry + dRy, spinning: false };
    placePin();
    animate(tr, { opacity: 0 }, { duration: 0.6, delay: 0.2 });
    return res;
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = message.trim();
    if (phase !== "idle") return;
    if (!rating) return toast.error(t("rv.pickStar"));
    if (text.length < 5) return toast.error(t("rv.minChars"));
    setPhase("sending");
    setPin(null);
    const request = submit({ code, rating, message: text, isPublic });
    const res = reduce || !globe.current ? await request : await fly(text, rating, request);
    if (res.error) {
      toast.error(res.error);
      setPhase("idle");
      return;
    }
    if (reduce || !globe.current) placePin();
    setSentAt(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
    setPhase("done");
    setCard(null);
    router.refresh(); // ambil kupon terima kasih yang baru dibuat
  }

  function edit() {
    setPhase("idle");
    setTimeout(() => field.current?.focus(), 50);
  }

  const sending = phase === "sending";
  const done = phase === "done";
  const today = new Date().toLocaleDateString(LOCALE_META[locale].intl, { day: "numeric", month: "short", year: "numeric" });

  return (
    <div
      ref={stage}
      data-testid="review-stage"
      className="relative isolate overflow-hidden rounded-3xl bg-[#0200A9] [background-image:radial-gradient(rgb(255_255_255/0.09)_1px,transparent_1px)] [background-size:22px_22px]"
      style={{ height: STAGE_H }}
    >
      {/* Cahaya atmosfer di belakang globe */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[205px] -z-10 size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(120_140_255/0.35),transparent_65%)]" />
      <div ref={glHost} aria-hidden className="pointer-events-none absolute inset-0 -z-[1]" />

      <div className="absolute inset-x-0 top-4 text-center text-white">
        <p className="text-xs font-semibold tracking-[0.25em] text-white/60 uppercase">{t("rv.header")}</p>
      </div>

      {/* Jejak terbang */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
        <path ref={trail} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" style={{ opacity: 0 }} />
      </svg>

      {/* Kartu pos (dilipat jadi pesawat) */}
      <div style={{ perspective: 700 }} className="pointer-events-none absolute inset-0">
        <div ref={postcard} className="absolute hidden rounded-md bg-white p-3 text-[#1f2023] shadow-xl ring-1 ring-black/10" style={{ transformOrigin: "50% 60%" }} aria-hidden>
          {card && (
            <div className="relative flex h-full flex-col rounded-[3px] border border-dashed border-black/20 p-2.5">
              <div className="absolute top-2 right-2 flex h-11 w-9 flex-col items-center justify-center rounded-[2px] bg-[#0200A9] text-white">
                <PaperPlane className="size-5" />
                <span className="text-[6px] font-bold tracking-wider">AIR MAIL</span>
              </div>
              <div className="absolute top-9 right-9 grid size-12 -rotate-12 place-items-center rounded-full border border-black/30 text-center font-mono text-[6px] leading-tight text-black/50">
                {today.toUpperCase()}
                <br />KE {recipient.city.toUpperCase()}
              </div>
              <p className="font-mono text-[9px] tracking-wider text-black/45">{today.toUpperCase()}</p>
              <div className="mt-1 flex gap-px">
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn("size-3", n <= card.rating ? "fill-amber-400 text-amber-400" : "text-neutral-300")} />)}
              </div>
              <p className="mt-1.5 line-clamp-4 pr-14 font-mono text-[10px] leading-snug">{card.text}</p>
              <p className="mt-auto font-mono text-[9px] text-black/45">— {clientName}</p>
            </div>
          )}
        </div>
      </div>
      <div ref={plane} className="pointer-events-none absolute top-0 left-0 hidden size-9 drop-shadow-[0_2px_6px_rgb(0_0_40/0.45)]" aria-hidden>
        <PaperPlane className="size-9" />
      </div>

      {/* Penanda kota tujuan */}
      <AnimatePresence>
        {pin && done && (
          <motion.div key="pin" className="absolute z-20" style={{ left: pin.x, top: pin.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_0_2px_rgb(255_255_255/0.7),0_0_12px_rgb(255_210_80)]" />
            <span className="absolute size-6 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-amber-300/40" />
            <motion.span className="absolute bottom-0 left-0 h-10 w-px -translate-x-1/2 bg-gradient-to-t from-amber-300 to-white/10" style={{ transformOrigin: "bottom" }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ type: "spring", duration: 0.5, delay: 0.1 }} />
            <motion.span
              role="status"
              className="absolute bottom-11 left-0 flex w-max -translate-x-1/2 items-center gap-1.5 rounded-full bg-white py-1 pr-3 pl-1 text-[13px] font-medium text-[#1f2023] shadow-md"
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", duration: 0.5, bounce: 0.2, delay: 0.3 }}
            >
              <img src="/logo.webp" alt="" className="h-4 w-6 rounded-[3px] object-cover" />
              {t("rv.landed", { city: recipient.city })}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kartu tulis review */}
      <form
        ref={form}
        onSubmit={send}
        className="absolute inset-x-3 bottom-3 mx-auto max-w-[24rem] rounded-[18px] bg-neutral-100 p-1 shadow-lg ring-1 ring-black/10"
      >
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div key="done" initial={{ opacity: 0, y: 8, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="rounded-[14px] bg-white p-4" data-testid="review-sent">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span className="grid size-5 place-items-center rounded-full bg-emerald-500 text-white"><Check className="size-3" /></span>
                {t("rv.sentTo", { city: recipient.city })}
                {sentAt && <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{sentAt}</span>}
              </p>
              <div className="mt-2"><Stars value={rating} readOnly size="size-4" /></div>
              <p className="mt-1.5 line-clamp-3 text-sm text-muted-foreground">&ldquo;{message.trim()}&rdquo;</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {t("rv.thanks", { name: clientName.split(" ")[0] })}
                {isPublic ? t("rv.maybePublic") : ""}
              </p>
              {reward && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-[#0200A9]/40 bg-[#0200A9]/[0.04] p-3" data-testid="review-reward">
                  <Gift className="size-5 shrink-0 text-[#0200A9]" />
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="font-semibold text-foreground">{reward.label}</p>
                    <p className="text-muted-foreground">{t("rv.nextSession", { d: reward.until })}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(reward.code).then(() => toast.success(t("acct.codeCopied")))}
                    className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-mono text-xs font-bold text-[#0200A9] ring-1 ring-[#0200A9]/20"
                  >
                    {reward.code} <Copy className="size-3" />
                  </button>
                </div>
              )}
              <button type="button" onClick={edit} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-100 px-3 text-sm font-medium hover:bg-neutral-200">
                <PencilLine className="size-4" /> {t("rv.editResend")}
              </button>
            </motion.div>
          ) : (
            <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="rounded-[14px] bg-white shadow-sm ring-1 ring-black/[0.06]">
                <div className="flex items-center gap-2 px-3 pt-2.5">
                  <span className="text-xs text-muted-foreground">{t("rv.to")}</span>
                  <img src="/logo.webp" alt="Fazt" className="h-4 w-6 rounded-[3px] object-cover" />
                  <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <MapPin className="size-3" /> {t("rv.team", { city: recipient.city })}
                  </span>
                </div>
                <div className="flex items-center gap-2 px-2.5 pt-2">
                  <Stars value={rating} onChange={setRating} />
                  <span className="text-xs font-medium text-muted-foreground">{rating ? t(`rv.w${rating}`) : ""}</span>
                </div>
                <label htmlFor={fieldId} className="sr-only">{t("rv.review")}</label>
                <textarea
                  ref={field}
                  id={fieldId}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && send()}
                  readOnly={sending}
                  rows={3}
                  maxLength={1500}
                  placeholder={t("rv.placeholder")}
                  className={cn("block w-full resize-none bg-transparent px-3 py-2 text-[15px]/6 outline-none placeholder:text-muted-foreground transition-opacity", sending && "opacity-0")}
                />
              </div>
              <div className="flex items-center gap-2 px-1.5 pt-1.5 pb-0.5">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-neutral-600">
                  <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} disabled={sending} className="size-3.5 accent-[#0200A9]" />
                  {t("rv.allowPublic")}
                </label>
                <motion.button
                  type="submit"
                  disabled={sending}
                  whileTap={reduce ? undefined : { scale: 0.96 }}
                  className="inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-[linear-gradient(rgb(255_255_255/0.14),rgb(255_255_255/0)_50%),linear-gradient(#1a18d6,#0200A9)] px-3.5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_0_0_1px_#01007a,0_3px_8px_-2px_rgb(2_0_169/0.45)] disabled:opacity-90"
                >
                  {sending ? t("rv.sending") : t("rv.send")}
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <PaperPlane className="size-4" />}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </div>
  );
}
