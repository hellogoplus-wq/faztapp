import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/", tone = "light" }: { className?: string; href?: string; tone?: "light" | "dark" }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label="Fazt Photo, beranda">
      <img src="/logo.webp" alt="" width={36} height={36} className="size-9 rounded-md bg-white object-contain" />
      <span className={cn("font-display text-2xl leading-none tracking-wide", tone === "dark" ? "text-white" : "text-foreground")}>
        FAZT
      </span>
    </Link>
  );
}
