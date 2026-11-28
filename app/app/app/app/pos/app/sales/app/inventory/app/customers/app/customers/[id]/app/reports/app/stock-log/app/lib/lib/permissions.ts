import type { SessionUser } from "./types"

export type Permission =
  | "pos"
  | "viewProducts"
  | "viewCustomers"
  | "editCustomers"
  | "viewAllSales"
  | "editProducts"
  | "editPrices"
  | "archiveProducts"
  | "adjustStock"
  | "refund"
  | "void"
  | "importExport"
  | "settings"
  | "reports"
  | "stockLog"

const CASHIER: Permission[] = ["pos", "viewProducts", "viewCustomers"]

export function can(user: SessionUser | null | undefined, permission: Permission): boolean {
  if (!user) return false
  if (user.role === "admin") return true
  return CASHIER.includes(permission)
}
