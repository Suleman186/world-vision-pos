import { computeTotals, defaultSettings } from "./data-ops"
import { nowIso, round2, toDateKey, uid } from "./format"
import type { AppData, Customer, Gender, PaymentMethod, Product, Sale, SaleLine, StockLogEntry, User } from "./types"

type Seed = [
  name: string,
  category: string,
  brand: string,
  shape: string,
  material: string,
  color: string,
  size: string,
  gender: Gender,
  cost: number,
  price: number,
  stock: number,
  cabinet: string,
  drawer: string,
]

const SEEDS: Seed[] = [
  ["Classic Aviator", "Sunglasses", "Ray-Ban", "Aviator", "Metal", "Gold / Green", "58-14-135", "Unisex", 14500, 24500, 9, "A", "1"],
  ["Wayfarer Matte", "Sunglasses", "Ray-Ban", "Square", "Acetate", "Matte Black", "50-22-150", "Unisex", 13800, 22900, 6, "A", "1"],
  ["Holbrook Sport", "Sunglasses", "Oakley", "Rectangle", "O-Matter", "Black / Prizm", "57-18-137", "Men", 16200, 27500, 4, "A", "2"],
  ["Cat-Eye Glam", "Sunglasses", "Vogue Eyewear", "Cat-Eye", "Acetate", "Tortoise", "54-17-140", "Women", 8200, 14500, 3, "A", "2"],
  ["Round Retro", "Sunglasses", "Carrera", "Round", "Metal", "Silver / Grey", "52-20-145", "Unisex", 9800, 16900, 0, "A", "3"],
  ["Kids Flex Shades", "Sunglasses", "Polaroid", "Rectangle", "TR90", "Blue", "46-15-125", "Kids", 2400, 4500, 12, "A", "4"],
  ["Titanium Rimless", "Frames", "Titan", "Rimless", "Titanium", "Gunmetal", "53-17-140", "Men", 7600, 13500, 7, "B", "1"],
  ["Slim Rectangle", "Frames", "Police", "Rectangle", "Metal", "Black", "54-18-145", "Men", 6800, 11900, 10, "B", "1"],
  ["Butterfly Acetate", "Frames", "Vogue Eyewear", "Butterfly", "Acetate", "Burgundy", "52-17-140", "Women", 5900, 10500, 2, "B", "2"],
  ["Half-Rim Office", "Frames", "Titan", "Rectangle", "Metal", "Brown", "55-17-140", "Unisex", 4200, 7900, 15, "B", "2"],
  ["Kids Bendable Frame", "Frames", "Miraflex", "Oval", "Silicone", "Pink", "44-16-120", "Kids", 2800, 5200, 8, "B", "3"],
  ["Bold Square TR90", "Frames", "Carrera", "Square", "TR90", "Navy", "53-19-145", "Unisex", 5400, 9800, 5, "B", "3"],
  ["Daily Disposable (30 pack)", "Contact Lenses", "Acuvue", "—", "Hydrogel", "Clear", "-1.00 to -6.00", "Unisex", 4200, 6500, 20, "C", "1"],
  ["Monthly Soft Lens (6 pack)", "Contact Lenses", "Bausch + Lomb", "—", "Silicone Hydrogel", "Clear", "-0.50 to -8.00", "Unisex", 3600, 5800, 14, "C", "1"],
  ["Colour Lens Hazel", "Contact Lenses", "FreshLook", "—", "Hydrogel", "Hazel", "Plano", "Unisex", 1800, 3200, 4, "C", "2"],
  ["Toric Lens (3 pack)", "Contact Lenses", "Acuvue", "—", "Silicone Hydrogel", "Clear", "Toric", "Unisex", 5200, 8200, 1, "C", "2"],
  ["Single Vision 1.56 AR", "Lenses", "Essilor", "—", "CR-39", "Clear", "1.56", "Unisex", 1800, 3800, 40, "C", "3"],
  ["Blue Cut 1.61", "Lenses", "Zeiss", "—", "Polycarbonate", "Clear", "1.61", "Unisex", 3900, 7500, 25, "C", "3"],
  ["Progressive Premium", "Lenses", "Hoya", "—", "Hi-Index", "Clear", "1.67", "Unisex", 12500, 22000, 6, "C", "4"],
  ["Photochromic Grey", "Lenses", "Essilor", "—", "CR-39", "Grey", "1.56", "Unisex", 4500, 8900, 3, "C", "4"],
  ["Hard Shell Case", "Accessories", "World Vision", "—", "Plastic", "Black", "Standard", "Unisex", 250, 600, 50, "D", "1"],
  ["Microfiber Cloth", "Accessories", "World Vision", "—", "Microfiber", "Blue", "15x15 cm", "Unisex", 60, 200, 120, "D", "1"],
  ["Lens Cleaning Spray 60ml", "Accessories", "Zeiss", "—", "—", "—", "60 ml", "Unisex", 350, 750, 30, "D", "2"],
  ["Contact Lens Solution 360ml", "Accessories", "Bausch + Lomb", "—", "—", "—", "360 ml", "Unisex", 900, 1600, 2, "D", "2"],
  ["Sports Strap", "Accessories", "Oakley", "—", "Neoprene", "Black", "Adjustable", "Unisex", 450, 1100, 9, "D", "3"],
]

const CUSTOMER_SEEDS: [string, string, string][] = [
  ["Sample Customer — Ayesha", "0300-0000001", "Prefers cat-eye frames"],
  ["Sample Customer — Bilal", "0300-0000002", ""],
  ["Sample Customer — Hina", "0300-0000003", "Contact lens user, monthly"],
  ["Sample Customer — Usman", "0300-0000004", ""],
  ["Sample Customer — Sana", "0300-0000005", "Progressive lenses"],
]

function prng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

export function buildSampleData(admin: User): Pick<AppData, "products" | "customers" | "sales" | "stockLog"> {
  const settings = defaultSettings()
  const created = nowIso()
  const products: Product[] = SEEDS.map((s, i) => ({
    id: uid("prd"),
    sku: `SAMPLE-${String(i + 1).padStart(3, "0")}`,
    name: s[0],
    category: s[1],
    brand: s[2],
    frameShape: s[3],
    material: s[4],
    color: s[5],
    size: s[6],
    gender: s[7],
    costPrice: s[8],
    sellingPrice: s[9],
    stock: s[10],
    lowStockThreshold: s[1] === "Accessories" ? 10 : settings.lowStockDefault,
    cabinet: s[11],
    drawer: s[12],
    shelfNote: i % 4 === 0 ? "Front row" : "",
    status: "active",
    isSample: true,
    createdAt: created,
    updatedAt: created,
  }))

  const customers: Customer[] = CUSTOMER_SEEDS.map(([name, phone, notes]) => ({
    id: uid("cus"),
    name,
    phone,
    email: "",
    notes,
    isSample: true,
    createdAt: created,
  }))

  const rand = prng(42)
  const methods: PaymentMethod[] = ["Cash", "Cash", "Card", "Easypaisa", "JazzCash", "Bank Transfer"]
  const sales: Sale[] = []
  const stockLog: StockLogEntry[] = []
  const sellable = products.filter((p) => p.stock > 0)

  for (let day = 29; day >= 0; day--) {
    const count = day === 0 ? 4 : Math.floor(rand() * 3)
    for (let n = 0; n < count; n++) {
      const date = new Date()
      date.setDate(date.getDate() - day)
      date.setHours(10 + Math.floor(rand() * 9), Math.floor(rand() * 60), 0, 0)
      if (date > new Date()) date.setTime(Date.now() - (count - n) * 60_000)
      const lineCount = 1 + Math.floor(rand() * 2)
      const lines: SaleLine[] = []
      for (let k = 0; k < lineCount; k++) {
        const p = sellable[Math.floor(rand() * sellable.length)]
        if (lines.some((l) => l.productId === p.id)) continue
        lines.push({
          productId: p.id,
          sku: p.sku,
          name: p.name,
          qty: 1,
          unitPrice: p.sellingPrice,
          costPrice: p.costPrice,
          lineDiscount: 0,
          refundedQty: 0,
        })
      }
      const discountValue = rand() < 0.25 ? 5 : 0
      const totals = computeTotals({ lines, discountType: "percent", discountValue, taxPercent: 0 })
      const method = methods[Math.floor(rand() * methods.length)]
      const received = method === "Cash" ? Math.ceil(totals.total / 1000) * 1000 : totals.total
      const customer = rand() < 0.5 ? customers[Math.floor(rand() * customers.length)] : undefined
      const prefix = `WV-${toDateKey(date).replaceAll("-", "")}-`
      const seq = sales.filter((s) => s.receiptNo.startsWith(prefix)).length + 1
      const sale: Sale = {
        id: uid("sale"),
        receiptNo: `${prefix}${String(seq).padStart(4, "0")}`,
        dateTime: date.toISOString(),
        customerId: customer?.id,
        customerName: customer?.name,
        customerPhone: customer?.phone,
        cashierId: admin.id,
        cashierName: admin.name,
        lines,
        ...totals,
        discountType: "percent",
        discountValue,
        taxPercent: 0,
        paymentMethod: method,
        amountReceived: received,
        change: round2(received - totals.total),
        status: "completed",
        refunds: [],
        refundedAmount: 0,
        isSample: true,
      }
      sales.push(sale)
      for (const l of lines) {
        stockLog.push({
          id: uid("log"),
          dateTime: sale.dateTime,
          productId: l.productId,
          sku: l.sku,
          productName: l.name,
          change: -l.qty,
          balanceAfter: 0,
          reason: "Sale",
          note: "",
          user: admin.name,
          receiptNo: sale.receiptNo,
          isSample: true,
        })
      }
    }
  }

  // Stock in SEEDS is the stock *after* these historical sales, so balances are reconstructed backwards.
  const running = new Map(products.map((p) => [p.id, p.stock]))
  const ordered = [...stockLog].sort((a, b) => b.dateTime.localeCompare(a.dateTime))
  for (const entry of ordered) {
    const balance = running.get(entry.productId) ?? 0
    entry.balanceAfter = balance
    running.set(entry.productId, balance - entry.change)
  }

  return {
    products,
    customers,
    sales: sales.sort((a, b) => b.dateTime.localeCompare(a.dateTime)),
    stockLog: ordered,
  }
}
