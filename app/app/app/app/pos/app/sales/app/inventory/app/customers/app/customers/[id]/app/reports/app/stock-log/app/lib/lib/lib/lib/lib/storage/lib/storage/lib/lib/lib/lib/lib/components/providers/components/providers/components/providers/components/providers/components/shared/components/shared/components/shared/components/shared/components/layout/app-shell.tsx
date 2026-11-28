"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  Boxes,
  CircleHelp,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  ShoppingCart,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useAppData } from "@/components/providers/app-store"
import { Logo, LogoMark } from "@/components/shared/logo"
import { can, type Permission } from "@/lib/permissions"
import { cn } from "@/lib/utils"

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  permission?: Permission
}

const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pos", label: "POS (Billing)", icon: ShoppingCart, permission: "pos" },
  { href: "/inventory", label: "Inventory", icon: Boxes, permission: "viewProducts" },
  { href: "/sales", label: "Sales History", icon: History },
  { href: "/customers", label: "Customers", icon: Users, permission: "viewCustomers" },
  { href: "/reports", label: "Reports", icon: BarChart3, permission: "reports" },
  { href: "/stock-log", label: "Stock Log", icon: ScrollText, permission: "stockLog" },
  { href: "/settings", label: "Settings", icon: Settings, permission: "settings" },
  { href: "/help", label: "Import help", icon: CircleHelp },
]

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  const { user, cart } = useAppData()
  const items = NAV.filter((i) => !i.permission || can(user, i.permission))
  const cartCount = cart.lines.reduce((s, l) => s + l.qty, 0)

  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href)
        const link = (
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-sidebar-ring/60",
              active
                ? "bg-sidebar-primary text-sidebar-primary-foreground"
                : "text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <item.icon className="size-5 shrink-0" aria-hidden="true" />
            {collapsed ? <span className="sr-only">{item.label}</span> : <span className="flex-1">{item.label}</span>}
            {!collapsed && item.href === "/pos" && cartCount > 0 ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                  active ? "bg-brand text-white" : "bg-sidebar-primary text-sidebar-primary-foreground",
                )}
              >
                {cartCount}
                <span className="sr-only"> items in cart</span>
              </span>
            ) : null}
          </Link>
        )
        return collapsed ? (
          <Tooltip key={item.href}>
            <TooltipTrigger render={link} />
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        ) : (
          <React.Fragment key={item.href}>{link}</React.Fragment>
        )
      })}
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, lock, logout } = useAppData()
  const [collapsed, setCollapsed] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh bg-background">
        <aside
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 flex-col gap-6 bg-sidebar p-3 text-sidebar-foreground transition-[width] lg:flex",
            collapsed ? "w-[4.5rem]" : "w-64",
          )}
        >
          <div className={cn("flex items-center px-1 pt-1", collapsed && "justify-center px-0")}>
            {collapsed ? <LogoMark inverted /> : <Logo inverted />}
          </div>
          <div className="flex-1 overflow-y-auto">
            <NavList collapsed={collapsed} />
          </div>
          <Button
            variant="ghost"
            className="justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose data-icon="inline-start" />}
            {collapsed ? null : "Collapse"}
          </Button>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 bg-sidebar p-3 text-sidebar-foreground" showCloseButton={false}>
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <div className="px-1 pt-1 pb-4">
              <Logo inverted />
            </div>
            <NavList collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-brand px-3 text-white sm:px-4 print:hidden">
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/10 hover:text-white lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
            <span className="font-semibold lg:hidden">World Vision</span>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <span className="hidden items-center gap-2 text-sm sm:flex">
                <UserRound className="size-4 text-primary" aria-hidden="true" />
                {user.name}
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold capitalize text-brand">
                  {user.role}
                </span>
              </span>
              <Button variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={logout}>
                Switch user
              </Button>
              <Button variant="secondary" onClick={lock}>
                <Lock data-icon="inline-start" />
                Lock
              </Button>
            </div>
          </header>
          <main id="main" className="flex-1 p-3 sm:p-6">
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
