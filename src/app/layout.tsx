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
import { LocaleProvider } from "@/i18n/client";
import { getI18n } from "@/i18n/server";
import { LOCALE_META } from "@/i18n/config";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

const DESC: Record<string, string> = {
  id: DEFAULT_DESCRIPTION,
  en: "Professional photographers for graduation, family, couple, prewedding and travel photos. Every photo toned in the Fazt style, gallery ready tomorrow. Book online.",
  ko: "졸업, 가족, 커플, 웨딩, 여행 사진 전문 포토그래퍼. 모든 사진을 Fazt 스타일로 보정해 내일 갤러리로 전달해요. 온라인 예약.",
  zh: "专业摄影师：毕业照、全家福、情侣照、婚纱照和旅拍。每张照片 Fazt 风格调色，相册次日交付。在线预订。",
};

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const title = t("home.title");
  return {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: "%s · Fazt Photo" },
  description: DESC[locale],
  keywords: ["jasa fotografer", "fotografer wisuda", "foto keluarga", "foto couple", "prewedding", "fotografer murah", "foto jadi besok", "Fazt Photo", "photographer Indonesia", "Bali photographer", "인도네시아 포토그래퍼", "印尼摄影师"],
  openGraph: { type: "website", locale: LOCALE_META[locale].og, alternateLocale: Object.values(LOCALE_META).map((m) => m.og).filter((o) => o !== LOCALE_META[locale].og), siteName: SITE_NAME, title, description: DESC[locale], url: locale === "id" ? "/" : `/${locale}` },
  twitter: { card: "summary_large_image", title, description: DESC[locale] },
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
}

export const viewport: Viewport = { themeColor: "#0200A9", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, messages } = await getI18n();
  return (
    <html lang={LOCALE_META[locale].html} suppressHydrationWarning className={cn("font-sans", montserrat.variable)}>
      <body className="min-h-svh antialiased">
        <LocaleProvider locale={locale} messages={messages}>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster richColors position="top-center" closeButton />
        <RefCapture />
        <Tracking />
        <PwaRegister />
        </LocaleProvider>
        <link rel="alternate" type="text/plain" href="/llms.txt" title="Ringkasan Fazt Photo untuk AI (llms.txt)" />
      </body>
    </html>
  );
}
