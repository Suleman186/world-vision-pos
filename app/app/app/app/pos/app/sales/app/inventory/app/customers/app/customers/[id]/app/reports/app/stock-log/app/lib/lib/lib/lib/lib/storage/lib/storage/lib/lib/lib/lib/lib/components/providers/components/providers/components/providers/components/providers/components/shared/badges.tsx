import { Archive, Glasses, MapPin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { locationLabel, stockStatus } from "@/lib/data-ops"
import type { Product, SaleStatus } from "@/lib/types"
import { saleStatusLabel } from "@/lib/receipt"
import { cn } from "@/lib/utils"

export function LocationBadge({
  product,
  className,
}: {
  product: Pick<Product, "cabinet" | "drawer">
  className?: string
}) {
  const missing = !product.cabinet && !product.drawer
  return (
    <Badge variant={missing ? "outline" : "secondary"} className={cn("gap-1 font-medium", className)}>
      <MapPin aria-hidden="true" />
      {locationLabel(product)}
    </Badge>
  )
}

export function StockBadge({ product }: { product: Pick<Product, "stock" | "lowStockThreshold" | "status"> }) {
  if (product.status === "archived") {
    return (
      <Badge variant="outline" className="gap-1">
        <Archive aria-hidden="true" />
        Archived
      </Badge>
    )
  }
  const status = stockStatus(product)
  if (status === "out") return <Badge variant="destructive">Out of stock</Badge>
  if (status === "low")
    return <Badge className="bg-amber-100 text-amber-800">Low stock</Badge>
  return <Badge variant="secondary">In stock</Badge>
}

export function StockCount({ product }: { product: Pick<Product, "stock" | "lowStockThreshold"> }) {
  const status = stockStatus(product)
  return (
    <span
      className={cn(
        "tabular-nums",
        status === "out" && "font-semibold text-destructive",
        status === "low" && "font-semibold text-amber-700",
      )}
    >
      {product.stock}
    </span>
  )
}

export function SampleBadge() {
  return (
    <Badge variant="outline" className="border-dashed text-muted-foreground">
      Sample
    </Badge>
  )
}

export function SaleStatusBadge({ status }: { status: SaleStatus }) {
  if (status === "completed") return <Badge variant="secondary">Completed</Badge>
  if (status === "void") return <Badge variant="destructive">Void</Badge>
  return <Badge className="bg-amber-100 text-amber-800">{saleStatusLabel(status)}</Badge>
}

export function ProductImage({
  product,
  className,
}: {
  product: Pick<Product, "image" | "name">
  className?: string
}) {
  if (product.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={product.image} alt={product.name} className={cn("rounded-lg border object-cover", className)} />
    )
  }
  return (
    <div
      role="img"
      aria-label={`No image for ${product.name}`}
      className={cn("flex items-center justify-center rounded-lg border bg-tint text-brand/60", className)}
    >
      <Glasses className="size-1/3" aria-hidden="true" />
    </div>
  )
}
