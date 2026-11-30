// Aturan review (tanpa database, mudah dites).

/** Review bisa dikirim setelah sesi selesai dipotret. */
export function canReview(b: { status: string; shotAt: Date | null }) {
  return ["SHOT", "PUBLISHED", "COMPLETED"].includes(b.status) && !!b.shotAt;
}

/** "Andi Wijaya" → "Andi W." (privasi klien di testimoni publik). */
export function publicName(name: string) {
  const parts = name.replace(/\[.*?\]/g, "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Klien Fazt";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

export function validateReview(rating: number, message: string): string | null {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return "Pilih bintang 1–5";
  if (message.trim().length < 5) return "Tulis review minimal 5 karakter";
  if (message.length > 1500) return "Review maksimal 1.500 karakter";
  return null;
}
