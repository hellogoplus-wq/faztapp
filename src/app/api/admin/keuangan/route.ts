import { currentUser, cityScope, userCan } from "@/lib/auth";
import { monthReport } from "@/lib/earnings";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Ekspor pembayaran sebulan ke CSV (buka di Excel / Google Sheets).
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || !userCan(user, "reports.view")) return new Response("Tidak punya akses", { status: 403 });
  const month = new URL(req.url).searchParams.get("bulan") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return new Response("Bulan tidak valid", { status: 400 });
  const r = await monthReport(month, cityScope(user, "reports.view"));
  const rows = [
    ["tanggal", "kode_booking", "jenis", "metode", "nominal", "catatan"],
    ...r.payments
      .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime())
      .map((p) => [p.paidAt.toISOString(), p.booking.code, p.kind, p.method, p.amount, p.note ?? ""]),
    [],
    ["ringkasan", "", "", "", "", ""],
    ["uang_masuk", "", "", "", r.inflow, ""],
    ["refund", "", "", "", r.refunds, ""],
    ["komisi_fotografer", "", "", "", r.commission, `${r.sessions} sesi`],
    ["estimasi_laba_kotor", "", "", "", r.grossProfit, ""],
  ];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="fazt-keuangan-${month}.csv"` },
  });
}
