import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { createHmac } from "node:crypto";
import { channelFee, invoiceSignature, verifyCallback } from "../src/lib/sakurupiah";

describe("Sakurupiah", () => {
  it("signature invoice sama dengan contoh di dokumentasi", () => {
    // Contoh resmi: api_id SANBOX-90976113, QRIS, d83heuie230948, 20000 → 3e06435796cc…
    expect(invoiceSignature("QRIS", "d83heuie230948", 20000, "SANBOX-90976113", "SANBOX-snuNYFCZ9q7KhDPpWSTv7243YRUCSrC")).toBe(
      "3e06435796cca95a6ff734e6d664a6d4cf06cca9d7c6cc3023622b3ab8e09840",
    );
  });
  it("validasi signature callback (HMAC body mentah)", () => {
    const body = JSON.stringify({ trx_id: "T1", merchant_ref: "R1", status: "berhasil", status_kode: 1 });
    const sig = createHmac("sha256", "kunci").update(body).digest("hex");
    expect(verifyCallback(body, sig, "kunci")).toBe(true);
    expect(verifyCallback(body, sig, "kunci-lain")).toBe(false);
    expect(verifyCallback(body + " ", sig, "kunci")).toBe(false);
    expect(verifyCallback(body, null, "kunci")).toBe(false);
  });
  it("biaya channel persen & nominal", () => {
    expect(channelFee({ fee: 0.7, feeType: "Percent", extraFee: 350 }, 100000)).toBe(1050);
    expect(channelFee({ fee: 4200, feeType: "Nominal", extraFee: 0 }, 100000)).toBe(4200);
  });
});
