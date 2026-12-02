"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookImage,
  CalendarDays,
  Camera,
  Images,
  Megaphone,
  Star,
  TrendingUp,
  Mail,
  Palette,
  Wallet,
  CircleHelp,
  TicketPercent,
  ChevronsUpDown,
  Globe,
  Home,
  LayoutGrid,
  LogOut,
  MapPin,
  Moon,
  Search,
  Sun,
  Tags,
  UserCog,
  Users,
  Contact,
  UserPlus,
  CreditCard,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { ThemeProvider, useTheme } from "@/components/watermelon/demostack-dashboard/components/demostack/theme-provider";

// Kerangka dari registry "demostack-dashboard" (watermelon), diadaptasi untuk Fazt:
// menu Fazt, navigasi Next.js, data user asli, notifikasi SLA, dan pencarian booking.

const ICONS = { marketing: TrendingUp, email: Mail, preset: Palette, finance: Wallet, review: Star, promo: Megaphone, faq: CircleHelp, calendar: CalendarDays, portfolio: Images, coupon: TicketPercent, home: Home, bookings: BookImage, catalog: LayoutGrid, pricing: Tags, cities: MapPin, team: Users, camera: Camera, account: UserCog, site: Globe, clients: Contact, recruit: UserPlus, payment: CreditCard };
export type IconKey = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: IconKey; group: "Operasional" | "Pengaturan" };
export type Alert = { id: string; title: string; description: string; href: string };

function initials(name: string) {
  return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export function AdminShell({
  children,
  nav,
  user,
  alerts,
  logout,
}: {
  children: ReactNode;
  nav: NavItem[];
  user: { name: string; email: string; roles: string };
  alerts: Alert[];
  logout: () => Promise<void>;
}) {
  return (
    <ThemeProvider storageKey="fazt-admin-theme">
      <SidebarProvider
        className="admin-shell h-svh gap-6 overflow-hidden bg-background"
        style={{ "--sidebar-width": "16.25rem", "--sidebar-width-icon": "5.125rem" } as CSSProperties}
      >
        <AdminSidebar nav={nav} user={user} logout={logout} />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden md:p-1.5 md:pl-0">
          <div className="sticky top-0 z-50 w-full shrink-0 bg-background">
            <AdminTopbar nav={nav} alerts={alerts} />
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="min-h-full border-x border-b md:rounded-b-2xl">{children}</div>
          </div>
        </main>
      </SidebarProvider>
    </ThemeProvider>
  );
}

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

function AdminSidebar({ nav, user, logout }: { nav: NavItem[]; user: { name: string; email: string; roles: string }; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const { isMobile, setOpenMobile } = useSidebar();
  const groups = (["Operasional", "Pengaturan"] as const).map((g) => ({ label: g, items: nav.filter((n) => n.group === g) })).filter((g) => g.items.length);

  return (
    <Sidebar collapsible="icon" className="border-none p-1.5">
      <SidebarHeader className="p-0">
        <div className="rounded-2xl border p-3 pt-3.5 group-data-[collapsible=icon]:p-2.5!">
          <div className="mb-5 flex items-center justify-between group-data-[collapsible=icon]:mb-2 group-data-[collapsible=icon]:justify-center">
            <Link href="/admin" className="flex items-center gap-2 group-data-[collapsible=icon]:hidden">
              <img src="/logo.webp" alt="" className="size-8 rounded-md bg-white object-contain" />
              <span className="font-display text-xl tracking-wide">FAZT</span>
            </Link>
            <SidebarTrigger className="size-10! [&_svg]:size-5! group-data-[collapsible=icon]:size-12!" />
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-secondary p-2 pr-2.5 group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-2!">
            <div className="flex size-7.5 items-center justify-center rounded-full bg-brand text-brand-foreground">
              <Camera className="size-3.5" />
            </div>
            <div className="flex flex-col items-start group-data-[collapsible=icon]:hidden">
              <p className="text-xs font-medium">Fazt Photo</p>
              <p className="text-[0.625rem] text-muted-foreground">{user.roles}</p>
            </div>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2.75 pt-6 pb-3 group-data-[collapsible=icon]:overflow-x-hidden!">
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="mb-3 text-sm">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-2">
                {group.items.map((item) => {
                  const active = isActive(pathname, item.href);
                  const Icon = ICONS[item.icon];
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className="h-auto group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:gap-0! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:[&>span]:hidden [&_svg]:size-5"
                      >
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className="flex items-center gap-2.5 rounded-xl border border-transparent p-3 text-muted-foreground aria-[current=page]:border-border aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground"
                          onClick={() => isMobile && setOpenMobile(false)}
                        >
                          <Icon className="size-5" />
                          <span className="text-base">{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-0">
        <div className="p-3 group-data-[collapsible=icon]:p-2.5!">
          <DropdownMenu>
            <DropdownMenuTrigger
              type="button"
              className="flex w-full items-center gap-2 border-none text-left outline-none group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0"
            >
              <Avatar className="size-10">
                <AvatarFallback className="bg-primary/10 text-primary">{initials(user.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="truncate font-medium">{user.name}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              </div>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  <p className="font-medium text-foreground">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/admin/akun"><UserCog /> Akun saya</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/fotografer"><Camera /> Portal fotografer</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={toggleTheme}>
                {theme === "dark" ? <Sun /> : <Moon />}
                {theme === "dark" ? "Mode terang" : "Mode gelap"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => logout()}>
                <LogOut /> Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function AdminTopbar({ nav, alerts }: { nav: NavItem[]; alerts: Alert[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mobileSearch, setMobileSearch] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const current = nav.find((n) => isActive(pathname, n.href)) ?? nav[0];
  const TitleIcon = current ? ICONS[current.icon] : Home;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (window.matchMedia("(max-width: 767px)").matches) setMobileSearch(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
      if (e.key === "Escape") setMobileSearch(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const search = (
    <form
      className="flex-1 md:flex-none"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/admin/bookings?q=${encodeURIComponent(q.trim())}`);
        setMobileSearch(false);
      }}
    >
      <InputGroup className="h-8.5 border-none bg-secondary p-1 pl-2.5 md:w-75">
        <InputGroupAddon className="pl-0">
          <Search className="size-3.5 text-muted-foreground" />
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          className="h-full p-0 px-1.5!"
          aria-label="Cari booking"
          placeholder="Cari nama, kode, no. HP…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q === "" && (
          <InputGroupAddon align="inline-end" className="hidden pr-0 text-muted-foreground md:flex">
            <span className="rounded-sm bg-background px-1.5 py-1 text-xs leading-none">⌘K</span>
          </InputGroupAddon>
        )}
      </InputGroup>
    </form>
  );

  return (
    <header className="flex h-16.5 items-center justify-between gap-3 border px-4 md:rounded-t-2xl md:px-7">
      {mobileSearch ? (
        <div className="flex w-full items-center gap-2.5 md:hidden">
          {search}
          <Button type="button" variant="outline" size="icon-lg" className="size-8.5 rounded-full" aria-label="Tutup pencarian" onClick={() => setMobileSearch(false)}>
            <X className="size-4.5" />
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center md:gap-4.5">
            <SidebarTrigger className="size-8.5 shrink-0 md:hidden [&_svg]:size-5!" />
            <div className="hidden shrink-0 items-center gap-1.5 md:flex">
              <TitleIcon className="size-4" />
              <h1 className="font-sans text-lg leading-none font-medium tracking-normal">{current?.label}</h1>
            </div>
            <div className="hidden md:block">{search}</div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Button asChild variant="secondary" size="lg" className="hidden h-8.5 gap-2 rounded-full px-4 lg:flex">
              <Link href="/" target="_blank"><Globe className="size-4" /> Lihat situs</Link>
            </Button>
            <Button type="button" variant="outline" size="icon-lg" className="size-8.5 rounded-full md:hidden" aria-label="Cari" onClick={() => setMobileSearch(true)}>
              <Search className="size-4.5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                type="button"
                className={buttonVariants({ variant: "outline", size: "icon-lg", className: "relative size-8.5 rounded-full" })}
                aria-label={`Notifikasi (${alerts.length})`}
              >
                <Bell className="size-4.5" />
                {alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                    {alerts.length}
                  </span>
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel>Perlu perhatian</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {alerts.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">Semua aman. Tidak ada yang perlu dicek.</p>}
                {alerts.map((a) => (
                  <DropdownMenuItem key={a.id} asChild className="items-start py-2">
                    <Link href={a.href}>
                      <div>
                        <p className="font-medium">{a.title}</p>
                        <p className="text-xs text-muted-foreground">{a.description}</p>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </>
      )}
    </header>
  );
}
