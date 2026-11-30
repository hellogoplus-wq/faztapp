"use client";

import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export type TabDef = { value: string; label: string; count?: number };

/** Tab akun klien. Tab aktif disimpan di URL (?tab=) supaya bisa dibagikan / tetap saat refresh. */
export function AkunTabs({ tabs, initial, children }: { tabs: TabDef[]; initial: string; children: React.ReactNode }) {
  return (
    <TabsPrimitive.Root
      defaultValue={initial}
      onValueChange={(v) => {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", v);
        window.history.replaceState(null, "", url);
      }}
      className="space-y-8"
    >
      <TabsPrimitive.List aria-label="Menu akun" className="sticky top-16 z-20 -mx-4 flex gap-1 overflow-x-auto border-b bg-background/90 px-4 backdrop-blur-xl [scrollbar-width:none]">
        {tabs.map((t) => (
          <TabsPrimitive.Trigger
            key={t.value}
            value={t.value}
            className={cn(
              "relative shrink-0 px-3 py-3 text-sm font-semibold text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground",
              "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-transparent data-[state=active]:text-foreground data-[state=active]:after:bg-primary",
            )}
          >
            {t.label}
            {t.count ? <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">{t.count}</span> : null}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {children}
    </TabsPrimitive.Root>
  );
}

export const TabPanel = TabsPrimitive.Content;
