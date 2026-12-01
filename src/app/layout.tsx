import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Montserrat } from "next/font/google";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { RefCapture } from "@/components/site/ref-capture";
import { Tracking } from "@/components/marketing/tracking";
import { PwaRegister } from "@/components/site/pwa";
import { DEFAULT_DESCRIPTION, HOME_TITLE, SITE_NAME, siteUrl } from "@/lib/seo";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: HOME_TITLE, template: "%s · Fazt Photo" },
  description: DEFAULT_DESCRIPTION,
  keywords: ["jasa fotografer", "fotografer wisuda", "foto keluarga", "foto couple", "prewedding", "fotografer murah", "foto jadi besok", "Fazt Photo"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "id_ID", siteName: SITE_NAME, title: HOME_TITLE, description: DEFAULT_DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: HOME_TITLE, description: DEFAULT_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
  category: "photography",
  applicationName: "Fazt Photo",
  appleWebApp: { capable: true, title: "Fazt", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#0200A9", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id-ID" suppressHydrationWarning className={cn("font-sans", montserrat.variable)}>
      <body className="min-h-svh antialiased">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster richColors position="top-center" closeButton />
        <RefCapture />
        <Tracking />
        <PwaRegister />
        <link rel="alternate" type="text/plain" href="/llms.txt" title="Ringkasan Fazt Photo untuk AI (llms.txt)" />
      </body>
    </html>
  );
}
