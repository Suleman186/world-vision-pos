export type Role = "admin" | "cashier"

export type Gender = "Men" | "Women" | "Unisex" | "Kids"
export const GENDERS: Gender[] = ["Men", "Women", "Unisex", "Kids"]

export type PaymentMethod = "Cash" | "Card" | "Bank Transfer" | "Easypaisa" | "JazzCash"
export const PAYMENT_METHODS: PaymentMethod[] = ["Cash", "Card", "Bank Transfer", "Easypaisa", "JazzCash"]

export type ProductStatus = "active" | "archived"

export interface Product {
  id: string
  sku: string
  name: string
  category: string
  brand: string
  frameShape: string
  material: string
  color: string
  size: string
  gender: Gender
  costPrice: number
  sellingPrice: number
  stock: number
  lowStockThreshold: number
  cabinet: string
  drawer: string
  shelfNote: string
  image?: string
  status: ProductStatus
  isSample?: boolean
  createdAt: string
  updatedAt: string
}

export interface Customer {
  id: string
  name: string
  phone: string
  email: string
  notes: string
  isSample?: boolean
  createdAt: string
}

export interface SaleLine {
  productId: string
  sku: string
  name: string
  qty: number
  unitPrice: number
  costPrice: number
  lineDiscount: number
  refundedQty: number
}

export type SaleStatus = "completed" | "partially_refunded" | "refunded" | "void"

export interface RefundRecord {
  dateTime: string
  by: string
  amount: number
  lines: { productId: string; sku: string; qty: number }[]
  restocked: boolean
}

export type DiscountType = "percent" | "fixed"

export interface Sale {
  id: string
  receiptNo: string
  dateTime: string
  customerId?: string
  customerName?: string
  customerPhone?: string
  cashierId: string
  cashierName: string
  lines: SaleLine[]
  subtotal: number
  discountType: DiscountType
  discountValue: number
  discountAmount: number
  taxPercent: number
  taxAmount: number
  total: number
  paymentMethod: PaymentMethod
  amountReceived: number
  change: number
  status: SaleStatus
  voidReason?: string
  refunds: RefundRecord[]
  refundedAmount: number
  isSample?: boolean
}

export type StockReason = "Sale" | "Return" | "Restock" | "Adjustment" | "Import"
export const STOCK_REASONS: StockReason[] = ["Sale", "Return", "Restock", "Adjustment", "Import"]

export type AdjustReason = "Restock" | "Damage" | "Lost" | "Correction" | "Return" | "Other"
export const ADJUST_REASONS: AdjustReason[] = ["Restock", "Damage", "Lost", "Correction", "Return", "Other"]

export interface StockLogEntry {
  id: string
  dateTime: string
  productId: string
  sku: string
  productName: string
  change: number
  balanceAfter: number
  reason: StockReason
  note: string
  user: string
  receiptNo?: string
  isSample?: boolean
}

export type AuditAction =
  | "price_change"
  | "stock_adjustment"
  | "void"
  | "refund"
  | "delete"
  | "archive"
  | "import"
  | "settings"
  | "user"
  | "data"

export interface AuditEntry {
  id: string
  dateTime: string
  user: string
  action: AuditAction
  details: string
}

export interface User {
  id: string
  name: string
  role: Role
  pinHash: string
  pinSalt: string
  createdAt: string
}

export interface Cabinet {
  id: string
  name: string
  drawers: string[]
}

export type PaperSize = "80mm" | "A4"

export interface Settings {
  storeName: string
  address: string
  phone: string
  taxPercent: number
  receiptFooter: string
  lowStockDefault: number
  paperSize: PaperSize
  autoLockMinutes: number
  cabinets: Cabinet[]
  categories: string[]
}

export interface CartLine {
  productId: string
  qty: number
  lineDiscount: number
}

export interface Cart {
  lines: CartLine[]
  discountType: DiscountType
  discountValue: number
  customerId?: string
}

export interface HeldCart extends Cart {
  id: string
  label: string
  heldAt: string
  heldBy: string
}

export interface AppData {
  version: 1
  settings: Settings
  products: Product[]
  customers: Customer[]
  sales: Sale[]
  stockLog: StockLogEntry[]
  audit: AuditEntry[]
  users: User[]
  heldCarts: HeldCart[]
  lastBackupAt?: string
  hasSampleData: boolean
}

export interface SessionUser {
  id: string
  name: string
  role: Role
}
