import { Scanner } from "./scanner";

export const metadata = { title: "Scan QR" };

export default function ScanPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-4xl">Scan QR check-in</h1>
        <p className="text-sm text-muted-foreground">Arahkan kamera ke QR di HP klien. Sesi dimulai setelah kamu konfirmasi.</p>
      </div>
      <Scanner />
    </div>
  );
}
