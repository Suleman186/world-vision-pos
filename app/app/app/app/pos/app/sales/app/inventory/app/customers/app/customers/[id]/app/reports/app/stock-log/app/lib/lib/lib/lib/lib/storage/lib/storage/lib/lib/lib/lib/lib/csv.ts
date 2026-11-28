import Papa from "papaparse"
import { addAudit, computeTotals, sanitizeText } from "./data-ops"
import { nowIso, round2, uid } from "./format"
import {
  GENDERS,
  PAYMENT_METHODS,
  type AppData,
  type Customer,
  type Gender,
  type PaymentMethod,
  type Product,
  type Sale,
  type SaleLine,
  type SaleStatus,
  type SessionUser,
  type StockLogEntry,
} from "./types"

export const PRODUCT_COLUMNS = [
  "sku",
  "name",
  "category",
  "brand",
  "frame_shape",
  "material",
  "color",
  "size",
  "gender",
  "cost_price",
  "selling_price",
  "stock_quantity",
  "low_stock_threshold",
  "cabinet",
  "drawer",
  "shelf_note",
  "status",
] as const

export const CUSTOMER_COLUMNS = ["customer_id", "name", "phone", "email", "notes"] as const

export const SALES_COLUMNS = [
  "receipt_no",
  "date_time",
  "customer_id",
  "sku",
  "quantity",
  "unit_price",
  "line_discount",
  "payment_method",
  "cashier",
  "status",
] as const

export const STOCK_LOG_COLUMNS = [
  "date_time",
  "sku",
  "product",
  "change",
  "balance_after",
  "reason",
  "note",
  "user",
  "receipt_no",
] as const

export type ImportKind = "products" | "customers" | "sales"

export const IMPORT_COLUMNS: Record<ImportKind, readonly string[]> = {
  products: PRODUCT_COLUMNS,
  customers: CUSTOMER_COLUMNS,
  sales: SALES_COLUMNS,
}

export const REQUIRED_COLUMNS: Record<ImportKind, string[]> = {
  products: ["sku", "name", "selling_price", "stock_quantity"],
  customers: ["name"],
  sales: ["receipt_no", "date_time", "sku", "quantity", "unit_price", "payment_method"],
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/

export function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : ""
  const text = String(value)
  const guarded = FORMULA_PREFIX.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(guarded) ? `"${guarded.replaceAll('"', '""')}"` : guarded
}

export function toCsv(header: readonly string[], rows: unknown[][]): string {
  return [header.join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\r\n")
}

export function downloadFile(filename: string, content: string | Blob, mime = "text/csv;charset=utf-8") {
  const blob = typeof content === "string" ? new Blob(["\uFEFF", content], { type: mime }) : content
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function productsToCsv(products: Product[]): string {
  return toCsv(
    PRODUCT_COLUMNS,
    products.map((p) => [
      p.sku,
      p.name,
      p.category,
      p.brand,
      p.frameShape,
      p.material,
      p.color,
      p.size,
      p.gender,
      p.costPrice,
      p.sellingPrice,
      p.stock,
      p.lowStockThreshold,
      p.cabinet,
      p.drawer,
      p.shelfNote,
      p.status,
    ]),
  )
}

export function customersToCsv(customers: Customer[]): string {
  return toCsv(
    CUSTOMER_COLUMNS,
    customers.map((c) => [c.id, c.name, c.phone, c.email, c.notes]),
  )
}

export function salesToCsv(sales: Sale[]): string {
  const rows: unknown[][] = []
  for (const s of sales) {
    for (const l of s.lines) {
      rows.push([
        s.receiptNo,
        s.dateTime,
        s.customerId ?? "",
        l.sku,
        l.qty,
        l.unitPrice,
        l.lineDiscount,
        s.paymentMethod,
        s.cashierName,
        s.status,
      ])
    }
  }
  return toCsv(SALES_COLUMNS, rows)
}

export function stockLogToCsv(entries: StockLogEntry[]): string {
  return toCsv(
    STOCK_LOG_COLUMNS,
    entries.map((e) => [
      e.dateTime,
      e.sku,
      e.productName,
      e.change,
      e.balanceAfter,
      e.reason,
      e.note,
      e.user,
      e.receiptNo ?? "",
    ]),
  )
}

export interface ParsedCsv {
  headers: string[]
  rows: Record<string, string>[]
}

export function parseCsvFile(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error("File is larger than 10 MB."))
      return
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim().toLowerCase().replace(/^\uFEFF/, ""),
      complete: (result) => {
        resolve({ headers: (result.meta.fields ?? []).filter(Boolean), rows: result.data.slice(0, 20000) })
      },
      error: (err) => reject(err),
    })
  })
}

export function autoMap(expected: readonly string[], headers: string[]): Record<string, string> {
  const normalized = new Map(headers.map((h) => [h.replace(/[\s-]+/g, "_"), h]))
  return Object.fromEntries(expected.map((col) => [col, normalized.get(col) ?? ""]))
}

function cell(row: Record<string, string>, mapping: Record<string, string>, col: string): string {
  const source = mapping[col]
  if (!source) return ""
  const raw = String(row[source] ?? "").trim()
  return /^'[=+\-@]/.test(raw) ? raw.slice(1) : raw
}

function parseNumber(value: string): number | null {
  if (value === "") return null
  const n = Number(value.replace(/,/g, "").replace(/^rs\.?\s*/i, ""))
  return Number.isFinite(n) ? n : null
}

export type PreviewStatus = "new" | "update" | "skip" | "error"

export interface PreviewRow {
  rowNumber: number
  status: PreviewStatus
  label: string
  messages: string[]
}

export interface ImportPreview {
  rows: PreviewRow[]
  counts: Record<PreviewStatus, number>
  notes: string[]
  apply: (data: AppData, user: SessionUser) => AppData
}

function countRows(rows: PreviewRow[]) {
  const counts: Record<PreviewStatus, number> = { new: 0, update: 0, skip: 0, error: 0 }
  for (const r of rows) counts[r.status]++
  return counts
}

export function previewProducts(
  parsed: ParsedCsv,
  mapping: Record<string, string>,
  data: AppData,
): ImportPreview {
  const existingBySku = new Map(data.products.map((p) => [p.sku.toLowerCase(), p]))
  const seen = new Set<string>()
  const rows: PreviewRow[] = []
  const valid: Product[] = []
  const newCategories = new Set<string>()
  const newLocations = new Set<string>()
  const knownCategories = new Set(data.settings.categories.map((c) => c.toLowerCase()))

  parsed.rows.forEach((row, index) => {
    const errors: string[] = []
    const sku = sanitizeText(cell(row, mapping, "sku"), 64)
    const name = sanitizeText(cell(row, mapping, "name"), 120)
    if (!sku) errors.push("SKU is required")
    if (!name) errors.push("Name is required")
    if (sku && seen.has(sku.toLowerCase())) errors.push("Duplicate SKU in file")
    const num = (col: string, fallback: number | null, integer = false) => {
      const raw = cell(row, mapping, col)
      const n = parseNumber(raw)
      if (raw !== "" && n === null) errors.push(`${col} is not a number`)
      const value = n ?? fallback
      if (value === null) {
        errors.push(`${col} is required`)
        return 0
      }
      if (value < 0) errors.push(`${col} cannot be negative`)
      if (integer && !Number.isInteger(value)) errors.push(`${col} must be a whole number`)
      return value
    }
    const existing = existingBySku.get(sku.toLowerCase())
    const costPrice = num("cost_price", existing?.costPrice ?? 0)
    const sellingPrice = num("selling_price", existing?.sellingPrice ?? null)
    const stock = num("stock_quantity", existing?.stock ?? null, true)
    const lowStockThreshold = num("low_stock_threshold", existing?.lowStockThreshold ?? data.settings.lowStockDefault, true)
    const genderRaw = cell(row, mapping, "gender")
    const gender = GENDERS.find((g) => g.toLowerCase() === genderRaw.toLowerCase())
    if (genderRaw && !gender) errors.push(`Gender must be one of ${GENDERS.join(", ")}`)
    const statusRaw = cell(row, mapping, "status").toLowerCase()
    if (statusRaw && statusRaw !== "active" && statusRaw !== "archived") errors.push("Status must be active or archived")
    const category = sanitizeText(cell(row, mapping, "category"), 60) || existing?.category || "Frames"
    const cabinet = sanitizeText(cell(row, mapping, "cabinet"), 20).toUpperCase()
    const drawer = sanitizeText(cell(row, mapping, "drawer"), 20)
    if (drawer && !cabinet) errors.push("Drawer given without a cabinet")

    if (errors.length) {
      rows.push({ rowNumber: index + 2, status: "error", label: sku || name || "—", messages: errors })
      return
    }
    seen.add(sku.toLowerCase())
    const messages: string[] = []
    if (!knownCategories.has(category.toLowerCase())) {
      newCategories.add(category)
      messages.push(`New category "${category}" will be added`)
    }
    if (cabinet) {
      const cab = data.settings.cabinets.find((c) => c.name.toUpperCase() === cabinet)
      if (!cab || (drawer && !cab.drawers.includes(drawer))) {
        newLocations.add(`Cabinet ${cabinet}${drawer ? ` · Drawer ${drawer}` : ""}`)
        messages.push("New storage location will be created")
      }
    }
    if (existing && existing.stock !== stock) messages.push(`Stock ${existing.stock} → ${stock}`)
    const ts = nowIso()
    valid.push({
      id: existing?.id ?? uid("prd"),
      sku,
      name,
      category,
      brand: sanitizeText(cell(row, mapping, "brand"), 60),
      frameShape: sanitizeText(cell(row, mapping, "frame_shape"), 40),
      material: sanitizeText(cell(row, mapping, "material"), 40),
      color: sanitizeText(cell(row, mapping, "color"), 40),
      size: sanitizeText(cell(row, mapping, "size"), 40),
      gender: (gender ?? existing?.gender ?? "Unisex") as Gender,
      costPrice,
      sellingPrice,
      stock,
      lowStockThreshold,
      cabinet,
      drawer,
      shelfNote: sanitizeText(cell(row, mapping, "shelf_note"), 80),
      image: existing?.image,
      status: statusRaw === "archived" ? "archived" : "active",
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts,
    })
    rows.push({ rowNumber: index + 2, status: existing ? "update" : "new", label: `${sku} — ${name}`, messages })
  })

  const notes: string[] = []
  if (newCategories.size) notes.push(`Categories to add: ${[...newCategories].join(", ")}`)
  if (newLocations.size) notes.push(`Locations to create: ${[...newLocations].join(", ")}`)

  return {
    rows,
    counts: countRows(rows),
    notes,
    apply: (current, user) => {
      const settings = { ...current.settings, cabinets: current.settings.cabinets.map((c) => ({ ...c, drawers: [...c.drawers] })) }
      const cats = new Set(settings.categories.map((c) => c.toLowerCase()))
      for (const p of valid) {
        if (!cats.has(p.category.toLowerCase())) {
          settings.categories.push(p.category)
          cats.add(p.category.toLowerCase())
        }
        if (p.cabinet) {
          let cab = settings.cabinets.find((c) => c.name.toUpperCase() === p.cabinet)
          if (!cab) {
            cab = { id: uid("cab"), name: p.cabinet, drawers: [] }
            settings.cabinets.push(cab)
          }
          if (p.drawer && !cab.drawers.includes(p.drawer)) cab.drawers.push(p.drawer)
        }
      }
      const byId = new Map(current.products.map((p) => [p.id, p]))
      const logs: StockLogEntry[] = []
      for (const p of valid) {
        const before = byId.get(p.id)?.stock ?? 0
        if (p.stock !== before) {
          logs.push({
            id: uid("log"),
            dateTime: nowIso(),
            productId: p.id,
            sku: p.sku,
            productName: p.name,
            change: p.stock - before,
            balanceAfter: p.stock,
            reason: "Import",
            note: "products.csv",
            user: user.name,
          })
        }
        byId.set(p.id, p)
      }
      const products = [...byId.values()]
      return addAudit(
        { ...current, settings, products, stockLog: [...logs, ...current.stockLog] },
        user,
        "import",
        `Imported products.csv: ${valid.length} rows applied`,
      )
    },
  }
}

export function previewCustomers(
  parsed: ParsedCsv,
  mapping: Record<string, string>,
  data: AppData,
): ImportPreview {
  const existingById = new Map(data.customers.map((c) => [c.id, c]))
  const rows: PreviewRow[] = []
  const valid: Customer[] = []
  const seen = new Set<string>()
  parsed.rows.forEach((row, index) => {
    const errors: string[] = []
    const id = sanitizeText(cell(row, mapping, "customer_id"), 64).replace(/[^A-Za-z0-9_\-]/g, "")
    const name = sanitizeText(cell(row, mapping, "name"), 100)
    const phone = sanitizeText(cell(row, mapping, "phone"), 30).replace(/[^\d+\-\s()]/g, "")
    const email = sanitizeText(cell(row, mapping, "email"), 120)
    if (!name) errors.push("Name is required")
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Email is not valid")
    if (id && seen.has(id)) errors.push("Duplicate customer_id in file")
    if (errors.length) {
      rows.push({ rowNumber: index + 2, status: "error", label: name || id || "—", messages: errors })
      return
    }
    if (id) seen.add(id)
    const existing = id ? existingById.get(id) : undefined
    valid.push({
      id: id || uid("cus"),
      name,
      phone,
      email,
      notes: sanitizeText(cell(row, mapping, "notes"), 300),
      createdAt: existing?.createdAt ?? nowIso(),
    })
    rows.push({ rowNumber: index + 2, status: existing ? "update" : "new", label: name, messages: [] })
  })
  return {
    rows,
    counts: countRows(rows),
    notes: [],
    apply: (current, user) => {
      const byId = new Map(current.customers.map((c) => [c.id, c]))
      for (const c of valid) byId.set(c.id, c)
      return addAudit(
        { ...current, customers: [...byId.values()] },
        user,
        "import",
        `Imported customers.csv: ${valid.length} rows applied`,
      )
    },
  }
}

const SALE_STATUSES: SaleStatus[] = ["completed", "partially_refunded", "refunded", "void"]

export function previewSales(parsed: ParsedCsv, mapping: Record<string, string>, data: AppData): ImportPreview {
  const productBySku = new Map(data.products.map((p) => [p.sku.toLowerCase(), p]))
  const customerIds = new Set(data.customers.map((c) => c.id))
  const existingReceipts = new Set(data.sales.map((s) => s.receiptNo))
  const rows: PreviewRow[] = []
  const groups = new Map<
    string,
    { dateTime: string; customerId?: string; payment: PaymentMethod; cashier: string; status: SaleStatus; lines: SaleLine[] }
  >()

  parsed.rows.forEach((row, index) => {
    const errors: string[] = []
    const messages: string[] = []
    const receiptNo = sanitizeText(cell(row, mapping, "receipt_no"), 40)
    const dateRaw = cell(row, mapping, "date_time")
    const date = new Date(dateRaw)
    const sku = sanitizeText(cell(row, mapping, "sku"), 64)
    const qty = parseNumber(cell(row, mapping, "quantity"))
    const unit = parseNumber(cell(row, mapping, "unit_price"))
    const disc = parseNumber(cell(row, mapping, "line_discount")) ?? 0
    const paymentRaw = cell(row, mapping, "payment_method")
    const payment = PAYMENT_METHODS.find((m) => m.toLowerCase() === paymentRaw.toLowerCase())
    const statusRaw = (cell(row, mapping, "status") || "completed").toLowerCase().replace(/\s+/g, "_") as SaleStatus
    const customerId = sanitizeText(cell(row, mapping, "customer_id"), 64)
    const product = productBySku.get(sku.toLowerCase())

    if (!receiptNo) errors.push("receipt_no is required")
    if (!dateRaw || Number.isNaN(date.getTime())) errors.push("date_time is not a valid date")
    if (!sku) errors.push("sku is required")
    else if (!product) errors.push(`SKU ${sku} not found in products (import products first)`)
    if (qty === null || !Number.isInteger(qty) || qty <= 0) errors.push("quantity must be a whole number above 0")
    if (unit === null || unit < 0) errors.push("unit_price must be 0 or more")
    if (disc < 0) errors.push("line_discount cannot be negative")
    if (!payment) errors.push(`payment_method must be one of ${PAYMENT_METHODS.join(", ")}`)
    if (!SALE_STATUSES.includes(statusRaw)) errors.push(`status must be one of ${SALE_STATUSES.join(", ")}`)
    if (receiptNo && existingReceipts.has(receiptNo)) {
      rows.push({ rowNumber: index + 2, status: "skip", label: receiptNo, messages: ["Receipt already exists"] })
      return
    }
    if (customerId && !customerIds.has(customerId)) messages.push("customer_id not found — sale will have no customer")
    if (errors.length || !product || !payment || qty === null || unit === null) {
      rows.push({ rowNumber: index + 2, status: "error", label: receiptNo || "—", messages: errors })
      return
    }
    const group = groups.get(receiptNo) ?? {
      dateTime: date.toISOString(),
      customerId: customerIds.has(customerId) ? customerId : undefined,
      payment,
      cashier: sanitizeText(cell(row, mapping, "cashier"), 60) || "Imported",
      status: statusRaw,
      lines: [],
    }
    group.lines.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      qty,
      unitPrice: unit,
      costPrice: product.costPrice,
      lineDiscount: Math.min(disc, qty * unit),
      refundedQty: statusRaw === "refunded" ? qty : 0,
    })
    groups.set(receiptNo, group)
    rows.push({ rowNumber: index + 2, status: "new", label: `${receiptNo} — ${product.name} × ${qty}`, messages })
  })

  return {
    rows,
    counts: countRows(rows),
    notes: [
      `${groups.size} receipt(s) will be created. Historical sales do not change current stock levels.`,
    ],
    apply: (current, user) => {
      const customers = new Map(current.customers.map((c) => [c.id, c]))
      const imported: Sale[] = [...groups.entries()].map(([receiptNo, g]) => {
        const totals = computeTotals({ lines: g.lines, discountType: "fixed", discountValue: 0, taxPercent: 0 })
        const customer = g.customerId ? customers.get(g.customerId) : undefined
        return {
          id: uid("sale"),
          receiptNo,
          dateTime: g.dateTime,
          customerId: customer?.id,
          customerName: customer?.name,
          customerPhone: customer?.phone,
          cashierId: "imported",
          cashierName: g.cashier,
          lines: g.lines,
          ...totals,
          discountType: "fixed",
          discountValue: 0,
          taxPercent: 0,
          paymentMethod: g.payment,
          amountReceived: totals.total,
          change: 0,
          status: g.status,
          refunds: [],
          refundedAmount: g.status === "refunded" ? totals.total : 0,
        }
      })
      const sales = [...imported, ...current.sales].sort((a, b) => b.dateTime.localeCompare(a.dateTime))
      return addAudit(
        { ...current, sales },
        user,
        "import",
        `Imported sales.csv: ${imported.length} receipts (${round2(imported.reduce((s, x) => s + x.total, 0))} PKR)`,
      )
    },
  }
}

export const PREVIEW_BUILDERS = {
  products: previewProducts,
  customers: previewCustomers,
  sales: previewSales,
} satisfies Record<ImportKind, (p: ParsedCsv, m: Record<string, string>, d: AppData) => ImportPreview>
