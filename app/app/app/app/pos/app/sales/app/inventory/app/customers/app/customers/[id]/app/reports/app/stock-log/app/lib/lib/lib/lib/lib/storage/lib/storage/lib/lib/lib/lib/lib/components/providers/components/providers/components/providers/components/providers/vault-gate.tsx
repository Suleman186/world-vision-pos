"use client"

import * as React from "react"
import { toast } from "sonner"
import {
  LoadingScreen,
  SetupScreen,
  UnlockScreen,
  UnsupportedScreen,
  UserSelectScreen,
} from "@/components/auth/auth-screens"
import { AppShell } from "@/components/layout/app-shell"
import { useAppStore } from "./app-store"
import { ConfirmProvider } from "./confirm-provider"
import { PrintProvider } from "./print-provider"
import { UiProvider } from "./ui-provider"

function InactivityLock({ minutes }: { minutes: number }) {
  const { lock } = useAppStore()
  const last = React.useRef(Date.now())

  React.useEffect(() => {
    const bump = () => {
      last.current = Date.now()
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"] as const
    for (const e of events) window.addEventListener(e, bump, { passive: true })
    const timer = setInterval(() => {
      if (Date.now() - last.current > minutes * 60_000) {
        lock()
        toast.info("Locked after inactivity")
      }
    }, 10_000)
    return () => {
      for (const e of events) window.removeEventListener(e, bump)
      clearInterval(timer)
    }
  }, [minutes, lock])

  return null
}

export function VaultGate({ children }: { children: React.ReactNode }) {
  const { status, data, user } = useAppStore()

  if (status === "loading") return <LoadingScreen />
  if (status === "unsupported") return <UnsupportedScreen />
  if (status === "no-vault") return <SetupScreen />
  if (status === "locked" || !data) return <UnlockScreen />

  const minutes = Math.max(1, data.settings.autoLockMinutes || 5)

  return (
    <>
      <InactivityLock minutes={minutes} />
      {user ? (
        <ConfirmProvider>
          <PrintProvider>
            <UiProvider>
              <AppShell>{children}</AppShell>
            </UiProvider>
          </PrintProvider>
        </ConfirmProvider>
      ) : (
        <UserSelectScreen />
      )}
    </>
  )
}
