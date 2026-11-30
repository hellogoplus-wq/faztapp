"use client";

import { CalendarPlus, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Tambah sesi ke kalender: .ics (iPhone, Outlook, kalender HP) dengan pengingat 1 jam, atau Google Calendar. */
export function AddToCalendar({ icsUrl, googleUrl, className }: { icsUrl: string; googleUrl: string; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="lg" className={className ?? "rounded-full"}>
          <CalendarPlus /> Tambah ke kalender <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Pengingat otomatis 1 jam sebelum sesi</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <a href={icsUrl}>iPhone / Apple / Outlook / HP lain</a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={googleUrl} target="_blank" rel="noreferrer">Google Calendar</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
