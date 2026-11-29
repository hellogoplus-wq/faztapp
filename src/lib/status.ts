import type { BookingStatus } from "@prisma/client";

export const STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_DP: "Menunggu DP",
  CONFIRMED: "Terkonfirmasi",
  SHOT: "Sudah dipotret",
  PUBLISHED: "Galeri terbit",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const STATUS_TONE: Record<BookingStatus, string> = {
  PENDING_DP: "warn",
  CONFIRMED: "blue",
  SHOT: "blue",
  PUBLISHED: "ok",
  COMPLETED: "ok",
  CANCELLED: "bad",
};
