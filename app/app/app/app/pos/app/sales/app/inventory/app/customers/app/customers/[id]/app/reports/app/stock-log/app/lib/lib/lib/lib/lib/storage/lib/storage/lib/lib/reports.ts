import { lineTotal, saleNetTotal, stockStatus } from "./data-ops"
import { round2, toDateKey } from "./format"
import type { AppData, Sale } from "./types"

export function salesInRange(sales: Sale[], from: Date, to: Date): Sale[] {
  const f = from.getTime()
  const t = to.getTime()
  return sales.filter((s) => {
    const time = new Date(s.dateTime).getTime()
    return time >= f && time <= t && s.status !== "void"
  })
}

/** Revenue per line after line discount, order discount and refunds; excludes tax. */
function netLines(sale: Sale) {
  const preTaxFactor = sale.subtotal > 0 ? (sale.subtotal - sale.discountAmount) / sale.subtotal : 0
  return sale.lines.map((l) => {
    const netQty = l.qty - l.refundedQty
    const revenue = l.qty > 0 ? (lineTotal(l) / l.qty) * netQty * preTaxFactor : 0
    return { line: l, netQty, revenue, cost: l.costPrice * netQty }
  })
}

export function buildReports(data: AppData, from: Date, to: Date) {
  const sales = salesInRange(data.sales, from, to)
  const productMap = new Map(data.products.map((p) => [p.id, p]))

  const byDay = new Map<string, { total: number; count: number }>()
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) byDay.set(toDateKey(d), { total: 0, count: 0 })
  const byPayment = new Map<string, { total: number; count: number }>()
  const byProduct = new Map<string, { sku: string; name: string; qty: number; revenue: number }>()
  const byCategory = new Map<string, { qty: number; revenue: number }>()
  let revenueExTax = 0
  let cost = 0
  let gross = 0
  let tax = 0

  for (const s of sales) {
    const net = saleNetTotal(s)
    gross += net
    tax += s.total > 0 ? s.taxAmount * (net / s.total) : 0
    const key = toDateKey(new Date(s.dateTime))
    const day = byDay.get(key) ?? { total: 0, count: 0 }
    day.total += net
    day.count += 1
    byDay.set(key, day)
    const pm = byPayment.get(s.paymentMethod) ?? { total: 0, count: 0 }
    pm.total += net
    pm.count += 1
    byPayment.set(s.paymentMethod, pm)
    for (const { line, netQty, revenue, cost: c } of netLines(s)) {
      revenueExTax += revenue
      cost += c
      const prod = byProduct.get(line.productId) ?? { sku: line.sku, name: line.name, qty: 0, revenue: 0 }
      prod.qty += netQty
      prod.revenue += revenue
      byProduct.set(line.productId, prod)
      const category = productMap.get(line.productId)?.category ?? "Unknown"
      const cat = byCategory.get(category) ?? { qty: 0, revenue: 0 }
      cat.qty += netQty
      cat.revenue += revenue
      byCategory.set(category, cat)
    }
  }

  const active = data.products.filter((p) => p.status === "active")
  const valuation = active.reduce(
    (acc, p) => ({
      units: acc.units + p.stock,
      cost: acc.cost + p.stock * p.costPrice,
      retail: acc.retail + p.stock * p.sellingPrice,
    }),
    { units: 0, cost: 0, retail: 0 },
  )

  const byLocation = new Map<string, { cabinet: string; drawer: string; items: number; units: number; value: number }>()
  for (const p of active) {
    const key = `${p.cabinet || "—"}|${p.drawer || "—"}`
    const loc = byLocation.get(key) ?? { cabinet: p.cabinet || "—", drawer: p.drawer || "—", items: 0, units: 0, value: 0 }
    loc.items += 1
    loc.units += p.stock
    loc.value += p.stock * p.costPrice
    byLocation.set(key, loc)
  }

  return {
    summary: {
      transactions: sales.length,
      gross: round2(gross),
      tax: round2(tax),
      revenueExTax: round2(revenueExTax),
      cost: round2(cost),
      profit: round2(revenueExTax - cost),
      margin: revenueExTax > 0 ? round2(((revenueExTax - cost) / revenueExTax) * 100) : 0,
      average: sales.length ? round2(gross / sales.length) : 0,
    },
    byDay: [...byDay.entries()].map(([date, v]) => ({ date, total: round2(v.total), count: v.count })),
    byPayment: [...byPayment.entries()].map(([method, v]) => ({ method, total: round2(v.total), count: v.count })).sort((a, b) => b.total - a.total),
    topProducts: [...byProduct.values()].filter((p) => p.qty > 0).sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 20).map((p) => ({ ...p, revenue: round2(p.revenue) })),
    byCategory: [...byCategory.entries()].map(([category, v]) => ({ category, qty: v.qty, revenue: round2(v.revenue) })).sort((a, b) => b.revenue - a.revenue),
    valuation: { ...valuation, cost: round2(valuation.cost), retail: round2(valuation.retail) },
    lowStock: active.filter((p) => stockStatus(p) !== "in").sort((a, b) => a.stock - b.stock),
    byLocation: [...byLocation.values()].sort((a, b) => `${a.cabinet}${a.drawer.padStart(4, "0")}`.localeCompare(`${b.cabinet}${b.drawer.padStart(4, "0")}`)),
  }
}
