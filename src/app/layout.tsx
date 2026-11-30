import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Montserrat } from "next/font/google";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { RefCapture } from "@/components/site/ref-capture";
import { PwaRegister } from "@/components/site/pwa";

const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Fazt Photo", template: "%s · Fazt Photo" },
  description: "Fazt jadinya, abadi kenangannya. Semua foto di-tone Fazt style, siap download dalam 24 jam.",
  applicationName: "Fazt Photo",
  appleWebApp: { capable: true, title: "Fazt", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#0200A9", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={cn("font-sans", montserrat.variable)}>
      <body className="min-h-svh antialiased">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster richColors position="top-center" closeButton />
        <RefCapture />
        <PwaRegister />
      </body>
    </html>
  );
}
