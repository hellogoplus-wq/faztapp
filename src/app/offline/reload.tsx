"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReloadButton() {
  return (
    <Button size="lg" className="rounded-full" onClick={() => window.location.reload()}>
      <RotateCw /> Coba lagi
    </Button>
  );
}
