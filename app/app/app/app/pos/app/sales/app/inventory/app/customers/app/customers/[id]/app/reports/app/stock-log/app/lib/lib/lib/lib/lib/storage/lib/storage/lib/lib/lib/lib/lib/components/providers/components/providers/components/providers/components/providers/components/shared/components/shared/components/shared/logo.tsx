import { Glasses } from "lucide-react"
import { cn } from "@/lib/utils"

export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg border-2 border-dashed",
        inverted ? "border-white/40 text-white" : "border-brand/40 text-brand",
        className,
      )}
    >
      <Glasses className="size-5" />
    </div>
  )
}

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <LogoMark inverted={inverted} />
      <span className={cn("text-lg font-semibold tracking-tight", inverted ? "text-white" : "text-brand")}>
        World Vision
      </span>
    </div>
  )
}
