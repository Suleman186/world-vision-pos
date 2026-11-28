import { nowIso, round2, toDateKey, uid } from "./format"
import type {
  AdjustReason,
  AppData,
  AuditAction,
  CartLine,
  Customer,
  DiscountType,
  PaymentMethod,
  Product,
  Sale,
  SaleLine,
  SessionUser,
  Settings,
  StockLogEntry,
  StockReason,
} from "./types"

export const DEFAULT_CATEGORIES = ["Frames", "Sunglasses", "Contact Lenses", "Lenses", "Accessories"]

export function defaultSettings(): Settings {
  return {
    storeName: "World Vision",
    address: "",
    phone: "",
    taxPercent: 0,
    receiptFooter: "Thank you for shopping with us.",
    lowStockDefault: 5,
    paperSize: "80mm",
    autoLockMinutes: 5,
    cabinets: ["A", "B", "C", "D"].map((name) => ({ id: uid("cab"), name, drawers: ["1", "2", "3", "4"] })),
    categories: [...DEFAULT_CATEGORIES],
  }
}

export function emptyData(): AppData {
  return {
    version: 1,
    settings: defaultSettings(),
    products: [],
    customers: [],
    sales: [],
    stockLog: [],
    audit: [],
    users: [],
    heldCarts: [],
    hasSampleData: false,
  }
}

export type StockStatus = "in" | "low" | "out"

export function stockStatus(p: Pick<Product, "stock" | "lowStockThreshold">): StockStatus {
  if (p.stock <= 0) return "out"
  if (p.stock <= p.lowStockThreshold) return "low"
  return "in"
}

export function locationLabel(p: Pick<Product, "cabinet" | "drawer">): string {
  if (!p.cabinet && !p.drawer) return "No location"
  const parts: string[] = []
  if (p.cabinet) parts.push(`Cabinet ${p.cabinet}`)
  if (p.drawer) parts.push(`Drawer ${p.drawer}`)
  return parts.join(" · ")
}

export function addAudit(data: AppData, user: SessionUser | string, action: AuditAction, details: string): AppData {
  const name = typeof user === "string" ? user : `${user.name} (${user.role})`
  return {
    ...data,
    audit: [{ id: uid("aud"), dateTime: nowIso(), user: name, action, details }, ...data.audit].slice(0, 5000),
  }
}

function makeLog(
  product: Product,
  change: number,
  reason: StockReason,
  user: string,
  note = "",
  receiptNo?: string,
  dateTime = nowIso(),
): StockLogEntry {
  return {
    id: uid("log"),
    dateTime,
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    change,
    balanceAfter: product.stock,
    reason,
    note,
    user,
    receiptNo,
    isSample: product.isSample,
  }
}

export interface TotalsInput {
  lines: { qty: number; unitPrice: number; lineDiscount: number }[]
  discountType: DiscountType
  discountValue: number
  taxPercent: number
}

export interface Totals {
  subtotal: number
  discountAmount: number
  taxAmount: number
  total: number
}

export function lineTotal(line: { qty: number; unitPrice: number; lineDiscount: number }): number {
  return round2(Math.max(0, line.qty * line.unitPrice - Math.max(0, line.lineDiscount)))
}

export function computeTotals(input: TotalsInput): Totals {
  const subtotal = round2(input.lines.reduce((sum, l) => sum + lineTotal(l), 0))
  const value = Math.max(0, input.discountValue || 0)
  const rawDiscount = input.discountType === "percent" ? (subtotal * Math.min(100, value)) / 100 : value
  const discountAmount = round2(Math.min(subtotal, rawDiscount))
  const taxable = subtotal - discountAmount
  const taxAmount = round2((taxable * Math.max(0, input.taxPercent || 0)) / 100)
  return { subtotal, discountAmount, taxAmount, total: round2(taxable + taxAmount) }
}

export function nextReceiptNo(sales: Sale[], date = new Date()): string {
  const key = toDateKey(date).replaceAll("-", "")
  const prefix = `WV-${key}-`
  let max = 0
  for (const s of sales) {
    if (s.receiptNo.startsWith(prefix)) {
      const n = Number.parseInt(s.receiptNo.slice(prefix.length), 10)
      if (Number.isFinite(n) && n > max) max = n
    }
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`
}

export interface CompleteSaleInput {
  lines: CartLine[]
  discountType: DiscountType
  discountValue: number
  customerId?: string
  paymentMethod: PaymentMethod
  amountReceived: number
}

export function completeSale(
  data: AppData,
  input: CompleteSaleInput,
  user: SessionUser,
): { data: AppData; result: Sale } {
  if (input.lines.length === 0) throw new Error("Cart is empty.")
  const productMap = new Map(data.products.map((p) => [p.id, p]))
  const saleLines: SaleLine[] = input.lines.map((line) => {
    const product = productMap.get(line.productId)
    if (!product) throw new Error("A product in the cart no longer exists.")
    if (product.status !== "active") throw new Error(`${product.name} is archived.`)
    if (!Number.isInteger(line.qty) || line.qty <= 0) throw new Error(`Invalid quantity for ${product.name}.`)
    if (line.qty > product.stock) throw new Error(`Only ${product.stock} left of ${product.name}.`)
    const maxDiscount = line.qty * product.sellingPrice
    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      qty: line.qty,
      unitPrice: product.sellingPrice,
      costPrice: product.costPrice,
      lineDiscount: round2(Math.min(maxDiscount, Math.max(0, line.lineDiscount || 0))),
      refundedQty: 0,
    }
  })
  const totals = computeTotals({
    lines: saleLines,
    discountType: input.discountType,
    discountValue: input.discountValue,
    taxPercent: data.settings.taxPercent,
  })
  const received = input.paymentMethod === "Cash" ? round2(input.amountReceived) : totals.total
  if (input.paymentMethod === "Cash" && received < totals.total) {
    throw new Error("Amount received is less than the total.")
  }
  const customer = input.customerId ? data.customers.find((c) => c.id === input.customerId) : undefined
  const dateTime = nowIso()
  const receiptNo = nextReceiptNo(data.sales)
  const sale: Sale = {
    id: uid("sale"),
    receiptNo,
    dateTime,
    customerId: customer?.id,
    customerName: customer?.name,
    customerPhone: customer?.phone,
    cashierId: user.id,
    cashierName: user.name,
    lines: saleLines,
    ...totals,
    discountType: input.discountType,
    discountValue: input.discountValue,
    taxPercent: data.settings.taxPercent,
    paymentMethod: input.paymentMethod,
    amountReceived: received,
    change: round2(Math.max(0, received - totals.total)),
    status: "completed",
    refunds: [],
    refundedAmount: 0,
  }

  const logs: StockLogEntry[] = []
  const qtyById = new Map<string, number>()
  for (const l of saleLines) qtyById.set(l.productId, (qtyById.get(l.productId) ?? 0) + l.qty)
  const products = data.products.map((p) => {
    const qty = qtyById.get(p.id)
    if (!qty) return p
    const updated = { ...p, stock: p.stock - qty, updatedAt: dateTime }
    logs.push(makeLog(updated, -qty, "Sale", user.name, "", receiptNo, dateTime))
    return updated
  })

  return {
    data: { ...data, products, sales: [sale, ...data.sales], stockLog: [...logs, ...data.stockLog] },
    result: sale,
  }
}

export type AdjustMode = "add" | "remove" | "set"

export function adjustStock(
  data: AppData,
  input: { productId: string; mode: AdjustMode; qty: number; reason: AdjustReason; note: string },
  user: SessionUser,
): AppData {
  const product = data.products.find((p) => p.id === input.productId)
  if (!product) throw new Error("Product not found.")
  const qty = Math.floor(input.qty)
  if (!Number.isFinite(qty) || qty < 0) throw new Error("Enter a valid quantity.")
  let newStock = product.stock
  if (input.mode === "add") newStock = product.stock + qty
  if (input.mode === "remove") newStock = product.stock - qty
  if (input.mode === "set") newStock = qty
  if (newStock < 0) throw new Error("Stock cannot go below zero.")
  const change = newStock - product.stock
  if (change === 0) throw new Error("No change in stock.")
  const updated = { ...product, stock: newStock, updatedAt: nowIso() }
  const logReason: StockReason =
    input.reason === "Restock" ? "Restock" : input.reason === "Return" ? "Return" : "Adjustment"
  const note = [input.reason !== logReason ? input.reason : "", input.note].filter(Boolean).join(" — ")
  const next: AppData = {
    ...data,
    products: data.products.map((p) => (p.id === product.id ? updated : p)),
    stockLog: [makeLog(updated, change, logReason, user.name, note), ...data.stockLog],
  }
  return addAudit(
    next,
    user,
    "stock_adjustment",
    `${product.sku} ${product.name}: ${product.stock} → ${newStock} (${input.reason}${input.note ? `: ${input.note}` : ""})`,
  )
}

export function saveProduct(
  data: AppData,
  product: Product,
  user: SessionUser,
  options: { initialStockReason?: StockReason } = {},
): AppData {
  const skuClash = data.products.find(
    (p) => p.sku.toLowerCase() === product.sku.toLowerCase() && p.id !== product.id,
  )
  if (skuClash) throw new Error(`SKU ${product.sku} is already used by ${skuClash.name}.`)
  const existing = data.products.find((p) => p.id === product.id)
  let next: AppData
  if (existing) {
    next = { ...data, products: data.products.map((p) => (p.id === product.id ? { ...product, updatedAt: nowIso() } : p)) }
    if (existing.sellingPrice !== product.sellingPrice || existing.costPrice !== product.costPrice) {
      next = addAudit(
        next,
        user,
        "price_change",
        `${product.sku}: selling ${existing.sellingPrice} → ${product.sellingPrice}, cost ${existing.costPrice} → ${product.costPrice}`,
      )
    }
  } else {
    const created = { ...product, createdAt: nowIso(), updatedAt: nowIso() }
    next = { ...data, products: [created, ...data.products] }
    if (created.stock > 0) {
      next = {
        ...next,
        stockLog: [
          makeLog(created, created.stock, options.initialStockReason ?? "Restock", user.name, "Initial stock"),
          ...next.stockLog,
        ],
      }
    }
  }
  return next
}

export function setProductsArchived(data: AppData, ids: string[], archived: boolean, user: SessionUser): AppData {
  const set = new Set(ids)
  const affected = data.products.filter((p) => set.has(p.id))
  const next = {
    ...data,
    products: data.products.map((p) =>
      set.has(p.id) ? { ...p, status: archived ? ("archived" as const) : ("active" as const), updatedAt: nowIso() } : p,
    ),
  }
  return addAudit(
    next,
    user,
    "archive",
    `${archived ? "Archived" : "Restored"} ${affected.length} product(s): ${affected.map((p) => p.sku).join(", ")}`,
  )
}

export function productInSales(data: AppData, productId: string): boolean {
  return data.sales.some((s) => s.lines.some((l) => l.productId === productId))
}

export function deleteProduct(data: AppData, productId: string, user: SessionUser): AppData {
  const product = data.products.find((p) => p.id === productId)
  if (!product) return data
  const next = { ...data, products: data.products.filter((p) => p.id !== productId) }
  return addAudit(next, user, "delete", `Deleted product ${product.sku} ${product.name}`)
}

export function refundSale(
  data: AppData,
  input: { saleId: string; lines: { productId: string; qty: number }[]; restock: boolean },
  user: SessionUser,
): AppData {
  const sale = data.sales.find((s) => s.id === input.saleId)
  if (!sale) throw new Error("Sale not found.")
  if (sale.status === "void" || sale.status === "refunded") throw new Error("This sale cannot be refunded.")
  const factor = sale.subtotal > 0 ? sale.total / sale.subtotal : 0
  let amount = 0
  const refundLines: { productId: string; sku: string; qty: number }[] = []
  const lines = sale.lines.map((line) => {
    const req = input.lines.find((r) => r.productId === line.productId)
    if (!req || req.qty <= 0) return line
    const available = line.qty - line.refundedQty
    const qty = Math.min(available, Math.floor(req.qty))
    if (qty <= 0) return line
    amount += (lineTotal(line) / line.qty) * qty * factor
    refundLines.push({ productId: line.productId, sku: line.sku, qty })
    return { ...line, refundedQty: line.refundedQty + qty }
  })
  if (refundLines.length === 0) throw new Error("Select at least one item to return.")
  const fully = lines.every((l) => l.refundedQty >= l.qty)
  const dateTime = nowIso()
  const refundedAmount = round2(sale.refundedAmount + amount)
  const updatedSale: Sale = {
    ...sale,
    lines,
    status: fully ? "refunded" : "partially_refunded",
    refundedAmount,
    refunds: [...sale.refunds, { dateTime, by: user.name, amount: round2(amount), lines: refundLines, restocked: input.restock }],
  }
  let products = data.products
  const logs: StockLogEntry[] = []
  if (input.restock) {
    products = data.products.map((p) => {
      const r = refundLines.find((l) => l.productId === p.id)
      if (!r) return p
      const updated = { ...p, stock: p.stock + r.qty, updatedAt: dateTime }
      logs.push(makeLog(updated, r.qty, "Return", user.name, "Customer return", sale.receiptNo, dateTime))
      return updated
    })
  }
  const next: AppData = {
    ...data,
    products,
    sales: data.sales.map((s) => (s.id === sale.id ? updatedSale : s)),
    stockLog: [...logs, ...data.stockLog],
  }
  return addAudit(
    next,
    user,
    "refund",
    `${sale.receiptNo}: refunded Rs ${round2(amount)} (${refundLines.map((l) => `${l.sku}×${l.qty}`).join(", ")})${input.restock ? ", stock restored" : ""}`,
  )
}

export function voidSale(data: AppData, saleId: string, reason: string, user: SessionUser): AppData {
  const sale = data.sales.find((s) => s.id === saleId)
  if (!sale) throw new Error("Sale not found.")
  if (sale.status === "void") throw new Error("Sale is already void.")
  if (!reason.trim()) throw new Error("A reason is required.")
  const dateTime = nowIso()
  const logs: StockLogEntry[] = []
  const products = data.products.map((p) => {
    const qty = sale.lines
      .filter((l) => l.productId === p.id)
      .reduce((sum, l) => sum + (l.qty - l.refundedQty), 0)
    if (qty <= 0) return p
    const updated = { ...p, stock: p.stock + qty, updatedAt: dateTime }
    logs.push(makeLog(updated, qty, "Return", user.name, `Void: ${reason}`, sale.receiptNo, dateTime))
    return updated
  })
  const next: AppData = {
    ...data,
    products,
    sales: data.sales.map((s) => (s.id === saleId ? { ...s, status: "void", voidReason: reason.trim() } : s)),
    stockLog: [...logs, ...data.stockLog],
  }
  return addAudit(next, user, "void", `${sale.receiptNo} voided: ${reason.trim()}`)
}

export function saleNetTotal(sale: Sale): number {
  if (sale.status === "void") return 0
  return round2(sale.total - sale.refundedAmount)
}

export function saleItemsCount(sale: Sale): number {
  return sale.lines.reduce((sum, l) => sum + l.qty, 0)
}

export function saveCustomer(data: AppData, customer: Customer): AppData {
  const exists = data.customers.some((c) => c.id === customer.id)
  return {
    ...data,
    customers: exists
      ? data.customers.map((c) => (c.id === customer.id ? customer : c))
      : [customer, ...data.customers],
  }
}

export function customerStats(data: AppData, customerId: string) {
  const sales = data.sales.filter((s) => s.customerId === customerId)
  const totalSpent = round2(sales.reduce((sum, s) => sum + saleNetTotal(s), 0))
  const last = sales.reduce<string | undefined>((acc, s) => (!acc || s.dateTime > acc ? s.dateTime : acc), undefined)
  return { sales, totalSpent, lastPurchase: last }
}

export function removeSampleData(data: AppData, user: SessionUser): AppData {
  const next: AppData = {
    ...data,
    products: data.products.filter((p) => !p.isSample),
    customers: data.customers.filter((c) => !c.isSample),
    sales: data.sales.filter((s) => !s.isSample),
    stockLog: data.stockLog.filter((l) => !l.isSample),
    heldCarts: [],
    hasSampleData: false,
  }
  return addAudit(next, user, "delete", "Removed all sample data")
}

export function sanitizeText(value: unknown, max = 200): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, max)
}
