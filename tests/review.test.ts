import { describe, expect, it } from "vitest";
import { canReview, publicName, validateReview } from "../src/lib/review-pure";

describe("review", () => {
  it("baru bisa setelah sesi selesai dipotret", () => {
    const shot = new Date();
    expect(canReview({ status: "SHOT", shotAt: shot })).toBe(true);
    expect(canReview({ status: "PUBLISHED", shotAt: shot })).toBe(true);
    expect(canReview({ status: "COMPLETED", shotAt: shot })).toBe(true);
    expect(canReview({ status: "CONFIRMED", shotAt: null })).toBe(false);
    expect(canReview({ status: "CANCELLED", shotAt: shot })).toBe(false);
  });
  it("nama publik disingkat demi privasi", () => {
    expect(publicName("Andi Wijaya Putra")).toBe("Andi P.");
    expect(publicName("Sinta")).toBe("Sinta");
    expect(publicName("  ")).toBe("Klien Fazt");
  });
  it("validasi bintang & isi", () => {
    expect(validateReview(0, "Bagus sekali")).toMatch(/bintang/);
    expect(validateReview(6, "Bagus sekali")).toMatch(/bintang/);
    expect(validateReview(5, "ok")).toMatch(/minimal/);
    expect(validateReview(5, "x".repeat(1501))).toMatch(/maksimal/);
    expect(validateReview(4, "Fotografernya ramah")).toBeNull();
  });
});
