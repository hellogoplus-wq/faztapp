/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["sharp", "archiver", "@prisma/client"],
    serverActions: { bodySizeLimit: "2mb" },
  },
};
export default nextConfig;
