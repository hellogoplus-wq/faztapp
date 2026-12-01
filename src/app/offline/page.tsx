import { WifiOff } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { ReloadButton } from "./reload";

export const metadata = { title: "Offline", robots: { index: false, follow: true } };

export default function Offline() {
  return (
    <main className="grid min-h-svh place-items-center bg-paper px-6 text-center">
      <div className="max-w-sm space-y-5">
        <div className="flex justify-center"><Logo href="/" /></div>
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><WifiOff className="size-7" /></div>
        <h1 className="text-3xl">Kamu sedang offline</h1>
        <p className="text-muted-foreground">Sambungkan internet lalu coba lagi. QR check-in, galeri, dan pembayaran butuh koneksi supaya selalu terbaru.</p>
        <ReloadButton />
      </div>
    </main>
  );
}
