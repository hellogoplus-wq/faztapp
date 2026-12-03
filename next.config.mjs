/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "archiver", "@prisma/client"],
  // Service worker PWA: selalu cek versi terbaru.
  async headers() {
    return [
      // Endpoint file pribadi (butuh login → 401): minta mesin pencari tidak mengindeks.
      ...["/api/akun/:path*", "/api/staff/:path*", "/api/admin/:path*", "/api/raw/:path*", "/api/proof/:path*", "/api/b/:path*", "/api/g/:path*"].map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
};
export default nextConfig;
