import { lineTotal } from "./data-ops"
import { formatDateTime, formatPKR } from "./format"
import type { PaperSize, Sale, Settings } from "./types"

export function saleStatusLabel(status: Sale["status"]): string {
  switch (status) {
    case "completed":
      return "Completed"
    case "partially_refunded":
      return "Partially refunded"
    case "refunded":
      return "Refunded"
    case "void":
      return "Void"
  }
}

export interface ReceiptModel {
  storeName: string
  address: string
  phone: string
  receiptNo: string
  dateTime: string
  cashier: string
  customer?: string
  customerPhone?: string
  lines: { name: string; qty: number; unitPrice: string; total: string; discount?: string }[]
  subtotal: string
  discount?: string
  tax?: string
  total: string
  paymentMethod: string
  amountReceived: string
  change: string
  footer: string
  status?: string
  refunded?: string
}

export function buildReceiptModel(sale: Sale, settings: Settings): ReceiptModel {
  return {
    storeName: settings.storeName || "World Vision",
    address: settings.address,
    phone: settings.phone,
    receiptNo: sale.receiptNo,
    dateTime: formatDateTime(sale.dateTime),
    cashier: sale.cashierName,
    customer: sale.customerName,
    customerPhone: sale.customerPhone,
    lines: sale.lines.map((l) => ({
      name: l.name,
      qty: l.qty,
      unitPrice: formatPKR(l.unitPrice),
      total: formatPKR(lineTotal(l)),
      discount: l.lineDiscount > 0 ? formatPKR(l.lineDiscount) : undefined,
    })),
    subtotal: formatPKR(sale.subtotal),
    discount:
      sale.discountAmount > 0
        ? `${sale.discountType === "percent" ? `(${sale.discountValue}%) ` : ""}-${formatPKR(sale.discountAmount)}`
        : undefined,
    tax: sale.taxAmount > 0 ? `(${sale.taxPercent}%) ${formatPKR(sale.taxAmount)}` : undefined,
    total: formatPKR(sale.total),
    paymentMethod: sale.paymentMethod,
    amountReceived: formatPKR(sale.amountReceived),
    change: formatPKR(sale.change),
    footer: settings.receiptFooter,
    status: sale.status !== "completed" ? saleStatusLabel(sale.status) : undefined,
    refunded: sale.refundedAmount > 0 ? formatPKR(sale.refundedAmount) : undefined,
  }
}

export async function downloadReceiptPdf(sale: Sale, settings: Settings, paper: PaperSize) {
  const { jsPDF } = await import("jspdf")
  const m = buildReceiptModel(sale, settings)
  const narrow = paper === "80mm"
  const width = narrow ? 80 : 210
  const margin = narrow ? 4 : 18
  const inner = width - margin * 2
  const base = narrow ? 8 : 10
  const lineH = narrow ? 4 : 5.5
  const estimatedHeight = narrow ? 90 + m.lines.length * 9 : 297
  const doc = new jsPDF({ unit: "mm", format: narrow ? [width, Math.max(120, estimatedHeight)] : "a4" })
  let y = margin + 2

  const text = (value: string, x: number, opts: { align?: "left" | "right" | "center"; bold?: boolean; size?: number } = {}) => {
    doc.setFont("helvetica", opts.bold ? "bold" : "normal")
    doc.setFontSize(opts.size ?? base)
    doc.text(value, x, y, { align: opts.align ?? "left" })
  }
  const rule = () => {
    doc.setDrawColor(150)
    doc.setLineDashPattern([0.8, 0.8], 0)
    doc.line(margin, y, width - margin, y)
    doc.setLineDashPattern([], 0)
    y += lineH * 0.8
  }
  const row = (left: string, right: string, bold = false) => {
    text(left, margin, { bold })
    text(right, width - margin, { align: "right", bold })
    y += lineH
  }

  doc.setDrawColor(11, 42, 91)
  doc.setLineWidth(0.4)
  const logo = narrow ? 10 : 14
  doc.roundedRect(width / 2 - logo / 2, y, logo, logo, 1.5, 1.5)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(narrow ? 7 : 9)
  doc.text("WV", width / 2, y + logo / 2 + 1.2, { align: "center" })
  y += logo + lineH
  text(m.storeName, width / 2, { align: "center", bold: true, size: base + 4 })
  y += lineH
  if (m.address) {
    for (const part of doc.splitTextToSize(m.address, inner) as string[]) {
      text(part, width / 2, { align: "center" })
      y += lineH
    }
  }
  if (m.phone) {
    text(m.phone, width / 2, { align: "center" })
    y += lineH
  }
  y += 1
  rule()
  row("Receipt", m.receiptNo, true)
  row("Date", m.dateTime)
  row("Cashier", m.cashier)
  if (m.customer) row("Customer", m.customer)
  if (m.customerPhone) row("Phone", m.customerPhone)
  if (m.status) row("Status", m.status, true)
  rule()

  for (const l of m.lines) {
    for (const part of doc.splitTextToSize(l.name, inner) as string[]) {
      text(part, margin, { bold: true })
      y += lineH
    }
    row(`  ${l.qty} × ${l.unitPrice}${l.discount ? ` (disc ${l.discount})` : ""}`, l.total)
  }
  rule()
  row("Subtotal", m.subtotal)
  if (m.discount) row("Discount", m.discount)
  if (m.tax) row("Tax", m.tax)
  y += 1
  doc.setFontSize(base + 3)
  row("TOTAL", m.total, true)
  rule()
  row("Payment", m.paymentMethod)
  row("Received", m.amountReceived)
  row("Change", m.change)
  if (m.refunded) row("Refunded", m.refunded, true)
  rule()
  if (m.footer) {
    for (const part of doc.splitTextToSize(m.footer, inner) as string[]) {
      text(part, width / 2, { align: "center" })
      y += lineH
    }
  }
  doc.save(`${m.receiptNo}.pdf`)
}
