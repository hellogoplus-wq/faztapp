/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "archiver", "@prisma/client"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
};
export default nextConfig;
