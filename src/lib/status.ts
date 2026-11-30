import type { BookingStatus } from "@prisma/client";

export const STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_DP: "Menunggu DP",
  CONFIRMED: "Terkonfirmasi",
  SHOT: "Sudah dipotret",
  PUBLISHED: "Galeri terbit",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const STATUS_CLASS: Record<BookingStatus, string> = {
  PENDING_DP: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  CONFIRMED: "bg-primary/10 text-primary",
  SHOT: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  PUBLISHED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  COMPLETED: "bg-muted text-muted-foreground",
  CANCELLED: "bg-destructive/10 text-destructive",
};
