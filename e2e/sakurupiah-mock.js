// Server tiruan Sakurupiah untuk uji (meniru endpoint, Bearer, signature HMAC, format respon).
//   node e2e/sakurupiah-mock.js 4777
const http = require("http");
const crypto = require("crypto");
const API_ID = process.env.SAKURUPIAH_API_ID || "ID-TEST";
const KEY = process.env.SAKURUPIAH_API_KEY || "kunci-uji";
const trx = new Map();
const ch = (kode, nama, tipe, biaya, percent) => ({ kode, nama, minimal: "500", maksimal: "20000000", biaya, percent, tipe, logo: null, status: "Aktif", addition: { tambahan_biaya: "0", jenis: "Nominal", default_expired: "24", settlement: "H+1" }, guide: { title: "", payment_guide: "" } });
const CHANNELS = [ch("QRISMU", "QRISMU", "DIRECT", "0.8", "Percent"), ch("QRIS", "QRIS", "DIRECT", "0.7", "Percent"), ch("BRIVA", "BRI Virtual-Account", "DIRECT", "4200", "Nominal"), ch("DANA", "DANA E-Wallet", "REDIRECT", "3", "Percent"), { ...ch("OVO", "OVO", "REDIRECT", "3", "Percent"), status: "Offline" }];
const send = (res, code, obj) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
};
http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      if (url.pathname === "/_set") {
        const t = trx.get(url.searchParams.get("trx"));
        if (t) t.status = url.searchParams.get("status");
        return send(res, 200, { ok: !!t });
      }
      if (url.pathname === "/_last") return send(res, 200, [...trx.values()].pop() || null);
      if (req.headers.authorization !== `Bearer ${KEY}`) return send(res, 200, { status: "400", message: "Unauthorized" });
      const f = new URLSearchParams(body);
      if (f.get("api_id") !== API_ID) return send(res, 200, { status: "400", message: "api_id salah" });
      if (url.pathname === "/list-payment.php") return send(res, 200, { status: "200", message: "success", data: CHANNELS });
      if (url.pathname === "/check_balance.php") return send(res, 200, { status: "200", message: "success", data: { nama_merchant: "FAZT UJI", balance: "50000", saldo_tersedia: "1050000" } });
      if (url.pathname === "/create.php") {
        const sig = crypto.createHmac("sha256", KEY).update(`${API_ID}${f.get("method")}${f.get("merchant_ref")}${f.get("amount")}`).digest("hex");
        if (f.get("signature") !== sig) return send(res, 200, { status: "400", message: "Signature tidak valid" });
        for (const k of ["phone", "amount", "merchant_ref", "callback_url", "return_url"]) if (!f.get(k)) return send(res, 200, { status: "400", message: `${k} wajib` });
        const id = `SBX-${crypto.randomBytes(5).toString("hex")}`;
        const amount = Number(f.get("amount"));
        const fee = f.get("merchant_fee") === "2" ? Math.ceil(amount * 0.007) : 0;
        const t = { trx_id: id, merchant_ref: f.get("merchant_ref"), method: f.get("method"), status: "pending", amount, callback_url: f.get("callback_url"), produk: f.getAll("produk[]") };
        trx.set(id, t);
        const exp = new Date(Date.now() + 7 * 3600e3 + 24 * 3600e3).toISOString().replace("T", " ").slice(0, 19);
        return send(res, 200, {
          status: "200",
          message: "success",
          data: [
            {
              via: CHANNELS.find((c) => c.kode === f.get("method"))?.nama,
              payment_kode: f.get("method"),
              trx_id: id,
              merchant_ref: t.merchant_ref,
              total: amount + fee,
              fee,
              expired: exp,
              payment_status: "pending",
              ...(f.get("method") === "QRIS" ? { qr: "00020101021226670016COM.NOBUBANK.WWW01189360050300000898240214" + id } : {}),
              // QRISMU: Sakurupiah mengirim link gambar QR, bukan string QRIS.
              ...(f.get("method") === "QRISMU" ? { qr: `https://sakurupiah.id/qr/${id}.png` } : {}),
              payment_no: f.get("method") === "BRIVA" ? "12412512811635242712" : f.get("method") === "DANA" ? `https://gopay.co.id/app/merchanttransfer?tref=${id}&amount=${amount}&activity=GP:RR&callback_url=&app=x` : "",
              checkout_url: `https://sakurupiah.id/invoice/${id}`,
            },
          ],
        });
      }
      if (url.pathname === "/status-transaction.php") {
        const t = trx.get(f.get("trx_id"));
        if (!t) return send(res, 200, { status: "400", message: "trx tidak ditemukan" });
        return send(res, 200, { status: "200", message: "success", data: [{ status: t.status }] });
      }
      send(res, 404, { status: "404", message: "not found" });
    });
  })
  .listen(Number(process.argv[2] || 4777), () => console.log("mock sakurupiah siap"));
