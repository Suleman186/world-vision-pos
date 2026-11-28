"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import type { PaperSize } from "@/lib/types"

type PrintFn = (content: React.ReactNode, paper: PaperSize) => void

const PrintContext = React.createContext<PrintFn | null>(null)

const PAGE_RULES: Record<PaperSize, string> = {
  "80mm": "@page { size: 80mm auto; margin: 3mm; }",
  A4: "@page { size: A4; margin: 14mm; }",
}

export function PrintProvider({ children }: { children: React.ReactNode }) {
  const [job, setJob] = React.useState<{ content: React.ReactNode; paper: PaperSize; id: number } | null>(null)
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => setMounted(true), [])

  React.useEffect(() => {
    if (!job) return
    const style = document.createElement("style")
    style.id = "print-page-size"
    style.textContent = PAGE_RULES[job.paper]
    document.head.appendChild(style)
    const done = () => {
      style.remove()
      setJob(null)
    }
    window.addEventListener("afterprint", done, { once: true })
    const timer = setTimeout(() => window.print(), 50)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("afterprint", done)
      style.remove()
    }
  }, [job])

  const print = React.useCallback<PrintFn>((content, paper) => {
    setJob({ content, paper, id: Date.now() })
  }, [])

  return (
    <PrintContext.Provider value={print}>
      {children}
      {mounted
        ? createPortal(
            <div id="print-root" data-paper={job?.paper}>
              {job?.content}
            </div>,
            document.body,
          )
        : null}
    </PrintContext.Provider>
  )
}

export function usePrint(): PrintFn {
  const ctx = React.useContext(PrintContext)
  if (!ctx) throw new Error("usePrint must be used inside PrintProvider")
  return ctx
}
