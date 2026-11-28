"use client"

import * as React from "react"
import { addAudit, emptyData } from "@/lib/data-ops"
import { nowIso, uid } from "@/lib/format"
import { buildSampleData } from "@/lib/sample-data"
import { hashPin } from "@/lib/storage/crypto"
import { createVault, eraseVault, saveVault, unlockVault, vaultExists } from "@/lib/storage/vault"
import type { AppData, Cart, Role, SessionUser, User } from "@/lib/types"

export type VaultStatus = "loading" | "unsupported" | "no-vault" | "locked" | "unlocked"

const EMPTY_CART: Cart = { lines: [], discountType: "percent", discountValue: 0 }

interface AppStore {
  status: VaultStatus
  data: AppData | null
  user: SessionUser | null
  cart: Cart
  setCart: (update: (cart: Cart) => Cart) => void
  setupVault: (input: { passphrase: string; adminName: string; pin: string; withSample: boolean }) => Promise<void>
  unlock: (passphrase: string) => Promise<void>
  login: (userId: string, pin: string) => Promise<boolean>
  logout: () => void
  lock: () => void
  run: (fn: (data: AppData) => AppData) => void
  runWith: <T>(fn: (data: AppData) => { data: AppData; result: T }) => T
  replaceData: (data: AppData) => void
  changePassphrase: (current: string, next: string) => Promise<void>
  erase: () => Promise<void>
  createUser: (input: { name: string; role: Role; pin: string }) => Promise<void>
  updateUserPin: (userId: string, pin: string) => Promise<void>
}

const AppStoreContext = React.createContext<AppStore | null>(null)

async function makeUser(name: string, role: Role, pin: string): Promise<User> {
  const pinSalt = uid()
  return { id: uid("usr"), name, role, pinSalt, pinHash: await hashPin(pin, pinSalt), createdAt: nowIso() }
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<VaultStatus>("loading")
  const [data, setData] = React.useState<AppData | null>(null)
  const [user, setUser] = React.useState<SessionUser | null>(null)
  const [cart, setCartState] = React.useState<Cart>(EMPTY_CART)
  const keyRef = React.useRef<CryptoKey | null>(null)
  const dataRef = React.useRef<AppData | null>(null)
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveChain = React.useRef<Promise<void>>(Promise.resolve())

  React.useEffect(() => {
    if (typeof indexedDB === "undefined" || !globalThis.crypto?.subtle) {
      setStatus("unsupported")
      return
    }
    vaultExists()
      .then((exists) => setStatus(exists ? "locked" : "no-vault"))
      .catch(() => setStatus("unsupported"))
  }, [])

  const flush = React.useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    const key = keyRef.current
    const snapshot = dataRef.current
    if (!key || !snapshot) return saveChain.current
    saveChain.current = saveChain.current.then(() => saveVault(key, snapshot)).catch((err) => {
      console.error("[v0] Failed to save encrypted data", err)
    })
    return saveChain.current
  }, [])

  const commit = React.useCallback(
    (next: AppData) => {
      dataRef.current = next
      setData(next)
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(flush, 300)
    },
    [flush],
  )

  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush()
    }
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onHide)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onHide)
    }
  }, [flush])

  const run = React.useCallback(
    (fn: (d: AppData) => AppData) => {
      if (!dataRef.current) throw new Error("App is locked.")
      commit(fn(dataRef.current))
    },
    [commit],
  )

  const runWith = React.useCallback(
    <T,>(fn: (d: AppData) => { data: AppData; result: T }): T => {
      if (!dataRef.current) throw new Error("App is locked.")
      const out = fn(dataRef.current)
      commit(out.data)
      return out.result
    },
    [commit],
  )

  const setupVault = React.useCallback<AppStore["setupVault"]>(async ({ passphrase, adminName, pin, withSample }) => {
    const admin = await makeUser(adminName, "admin", pin)
    let initial: AppData = { ...emptyData(), users: [admin] }
    if (withSample) initial = { ...initial, ...buildSampleData(admin), hasSampleData: true }
    initial = addAudit(initial, `${admin.name} (admin)`, "data", "Encrypted store created")
    keyRef.current = await createVault(passphrase, initial)
    dataRef.current = initial
    setData(initial)
    setUser({ id: admin.id, name: admin.name, role: admin.role })
    setStatus("unlocked")
  }, [])

  const unlock = React.useCallback<AppStore["unlock"]>(async (passphrase) => {
    const { key, data: loaded } = await unlockVault<AppData>(passphrase)
    keyRef.current = key
    const merged: AppData = { ...emptyData(), ...loaded, settings: { ...emptyData().settings, ...loaded.settings } }
    dataRef.current = merged
    setData(merged)
    setUser(null)
    setStatus("unlocked")
  }, [])

  const login = React.useCallback<AppStore["login"]>(async (userId, pin) => {
    const found = dataRef.current?.users.find((u) => u.id === userId)
    if (!found) return false
    const hash = await hashPin(pin, found.pinSalt)
    if (hash !== found.pinHash) return false
    setUser({ id: found.id, name: found.name, role: found.role })
    return true
  }, [])

  const logout = React.useCallback(() => {
    setUser(null)
    setCartState(EMPTY_CART)
  }, [])

  const lock = React.useCallback(() => {
    void flush()
    keyRef.current = null
    dataRef.current = null
    setData(null)
    setUser(null)
    setCartState(EMPTY_CART)
    setStatus("locked")
  }, [flush])

  const replaceData = React.useCallback((next: AppData) => commit(next), [commit])

  const changePassphrase = React.useCallback<AppStore["changePassphrase"]>(
    async (current, next) => {
      await flush()
      await unlockVault<AppData>(current)
      if (!dataRef.current) throw new Error("App is locked.")
      keyRef.current = await createVault(next, dataRef.current)
    },
    [flush],
  )

  const erase = React.useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    keyRef.current = null
    dataRef.current = null
    await saveChain.current
    await eraseVault()
    setData(null)
    setUser(null)
    setCartState(EMPTY_CART)
    setStatus("no-vault")
  }, [])

  const createUser = React.useCallback<AppStore["createUser"]>(
    async ({ name, role, pin }) => {
      const created = await makeUser(name, role, pin)
      run((d) => ({ ...d, users: [...d.users, created] }))
    },
    [run],
  )

  const updateUserPin = React.useCallback<AppStore["updateUserPin"]>(
    async (userId, pin) => {
      const pinSalt = uid()
      const pinHash = await hashPin(pin, pinSalt)
      run((d) => ({ ...d, users: d.users.map((u) => (u.id === userId ? { ...u, pinSalt, pinHash } : u)) }))
    },
    [run],
  )

  const setCart = React.useCallback((update: (c: Cart) => Cart) => setCartState(update), [])

  const value = React.useMemo<AppStore>(
    () => ({
      status,
      data,
      user,
      cart,
      setCart,
      setupVault,
      unlock,
      login,
      logout,
      lock,
      run,
      runWith,
      replaceData,
      changePassphrase,
      erase,
      createUser,
      updateUserPin,
    }),
    [status, data, user, cart, setCart, setupVault, unlock, login, logout, lock, run, runWith, replaceData, changePassphrase, erase, createUser, updateUserPin],
  )

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}

export function useAppStore(): AppStore {
  const ctx = React.useContext(AppStoreContext)
  if (!ctx) throw new Error("useAppStore must be used inside AppStoreProvider")
  return ctx
}

export function useAppData() {
  const store = useAppStore()
  if (!store.data || !store.user) throw new Error("App is locked")
  return { ...store, data: store.data, user: store.user }
}
