/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "archiver", "@prisma/client"],
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
};
export default nextConfig;
