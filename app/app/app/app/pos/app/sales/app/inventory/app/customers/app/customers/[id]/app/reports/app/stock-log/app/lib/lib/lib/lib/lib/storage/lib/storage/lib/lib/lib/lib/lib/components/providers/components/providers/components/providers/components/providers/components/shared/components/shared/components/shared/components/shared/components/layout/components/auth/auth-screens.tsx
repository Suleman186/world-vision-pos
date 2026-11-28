"use client"

import * as React from "react"
import { AlertTriangle, KeyRound, Loader2, Lock, ShieldCheck, UserRound } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Logo } from "@/components/shared/logo"
import { useAppStore } from "@/components/providers/app-store"
import { passphraseStrength } from "@/lib/storage/crypto"
import { cn } from "@/lib/utils"

function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-brand p-4">
      <Logo inverted />
      <div className="w-full max-w-md">{children}</div>
    </main>
  )
}

const PIN_PATTERN = /^\d{4,6}$/

export function StrengthMeter({ value }: { value: string }) {
  const s = passphraseStrength(value)
  return (
    <div className="flex flex-col gap-1.5" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full bg-muted",
              value && i < s.score && (s.score <= 1 ? "bg-destructive" : s.score === 2 ? "bg-amber-500" : "bg-primary"),
            )}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Strength: <span className="font-medium text-foreground">{value ? s.label : "—"}</span>. Use at least 10
        characters; a short sentence works well.
      </p>
    </div>
  )
}

export function SetupScreen() {
  const { setupVault } = useAppStore()
  const [passphrase, setPassphrase] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [name, setName] = React.useState("")
  const [pin, setPin] = React.useState("")
  const [withSample, setWithSample] = React.useState(true)
  const [understood, setUnderstood] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [submitted, setSubmitted] = React.useState(false)

  const strength = passphraseStrength(passphrase)
  const errors = {
    passphrase: !strength.acceptable ? "Choose a stronger passphrase (10+ characters, mixed types)." : "",
    confirm: confirm !== passphrase ? "Passphrases do not match." : "",
    name: !name.trim() ? "Enter the admin name." : "",
    pin: !PIN_PATTERN.test(pin) ? "PIN must be 4–6 digits." : "",
  }
  const valid = !Object.values(errors).some(Boolean) && understood

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!valid) return
    setBusy(true)
    try {
      await setupVault({ passphrase, adminName: name.trim().slice(0, 60), pin, withSample })
      toast.success("Encrypted store created")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the store")
      setBusy(false)
    }
  }

  return (
    <AuthFrame>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl text-brand">Set up this device</CardTitle>
          <CardDescription>
            All data is encrypted in this browser with a passphrase only you know.
          </CardDescription>
        </CardHeader>
        <form onSubmit={submit} noValidate>
          <CardContent>
            <FieldGroup>
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>Do not forget your passphrase</AlertTitle>
                <AlertDescription>
                  It is never stored anywhere. If it is forgotten, the data cannot be recovered by anyone.
                </AlertDescription>
              </Alert>
              <Field data-invalid={submitted && !!errors.passphrase}>
                <FieldLabel htmlFor="setup-pass">Passphrase</FieldLabel>
                <Input
                  id="setup-pass"
                  type="password"
                  autoComplete="new-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  aria-invalid={submitted && !!errors.passphrase}
                  autoFocus
                />
                <StrengthMeter value={passphrase} />
                {submitted && errors.passphrase ? <FieldError>{errors.passphrase}</FieldError> : null}
              </Field>
              <Field data-invalid={submitted && !!errors.confirm}>
                <FieldLabel htmlFor="setup-confirm">Confirm passphrase</FieldLabel>
                <Input
                  id="setup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  aria-invalid={submitted && !!errors.confirm}
                />
                {submitted && errors.confirm ? <FieldError>{errors.confirm}</FieldError> : null}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={submitted && !!errors.name}>
                  <FieldLabel htmlFor="setup-name">Admin name</FieldLabel>
                  <Input
                    id="setup-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="off"
                    aria-invalid={submitted && !!errors.name}
                  />
                  {submitted && errors.name ? <FieldError>{errors.name}</FieldError> : null}
                </Field>
                <Field data-invalid={submitted && !!errors.pin}>
                  <FieldLabel htmlFor="setup-pin">Admin PIN</FieldLabel>
                  <Input
                    id="setup-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                    autoComplete="off"
                    aria-invalid={submitted && !!errors.pin}
                  />
                  {submitted && errors.pin ? <FieldError>{errors.pin}</FieldError> : null}
                </Field>
              </div>
              <Field orientation="horizontal">
                <Checkbox id="setup-sample" checked={withSample} onCheckedChange={(v) => setWithSample(Boolean(v))} />
                <FieldLabel htmlFor="setup-sample" className="font-normal">
                  Load dummy sample products for testing (removable later)
                </FieldLabel>
              </Field>
              <Field orientation="horizontal" data-invalid={submitted && !understood}>
                <Checkbox
                  id="setup-understand"
                  checked={understood}
                  onCheckedChange={(v) => setUnderstood(Boolean(v))}
                  aria-invalid={submitted && !understood}
                />
                <FieldLabel htmlFor="setup-understand" className="font-normal">
                  I understand a forgotten passphrase means the data is lost.
                </FieldLabel>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="mt-6">
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <ShieldCheck data-icon="inline-start" />}
              {busy ? "Encrypting…" : "Create encrypted store"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </AuthFrame>
  )
}

export function UnlockScreen() {
  const { unlock } = useAppStore()
  const [passphrase, setPassphrase] = React.useState("")
  const [error, setError] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passphrase) return
    setBusy(true)
    setError("")
    try {
      await unlock(passphrase)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlock")
      setBusy(false)
    }
  }

  return (
    <AuthFrame>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl text-brand">
            <Lock className="size-5" aria-hidden="true" />
            Locked
          </CardTitle>
          <CardDescription>Enter the passphrase to decrypt this device&apos;s data.</CardDescription>
        </CardHeader>
        <form onSubmit={submit}>
          <CardContent>
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="unlock-pass">Passphrase</FieldLabel>
              <Input
                id="unlock-pass"
                type="password"
                autoComplete="current-password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                aria-invalid={!!error}
                autoFocus
              />
              {error ? <FieldError>{error}</FieldError> : null}
            </Field>
          </CardContent>
          <CardFooter className="mt-6">
            <Button type="submit" size="lg" className="w-full" disabled={busy || !passphrase}>
              {busy ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <KeyRound data-icon="inline-start" />}
              {busy ? "Decrypting…" : "Unlock"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </AuthFrame>
  )
}

export function UserSelectScreen() {
  const { data, login, lock } = useAppStore()
  const users = data?.users ?? []
  const [selected, setSelected] = React.useState<string | null>(users.length === 1 ? users[0].id : null)
  const [pin, setPin] = React.useState("")
  const [error, setError] = React.useState("")
  const [attempts, setAttempts] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const pinRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (selected) pinRef.current?.focus()
  }, [selected])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected || !pin) return
    setBusy(true)
    const ok = await login(selected, pin)
    setBusy(false)
    if (!ok) {
      const next = attempts + 1
      setAttempts(next)
      setPin("")
      if (next >= 5) {
        toast.error("Too many wrong PINs. Locked.")
        lock()
        return
      }
      setError(`Wrong PIN. ${5 - next} attempt(s) left before lock.`)
    }
  }

  return (
    <AuthFrame>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl text-brand">Who is using the counter?</CardTitle>
          <CardDescription>Select your profile and enter your PIN.</CardDescription>
        </CardHeader>
        <form onSubmit={submit}>
          <CardContent>
            <FieldGroup>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="User profile">
                {users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    role="radio"
                    aria-checked={selected === u.id}
                    onClick={() => {
                      setSelected(u.id)
                      setError("")
                    }}
                    className={cn(
                      "flex min-h-14 items-center gap-3 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                      selected === u.id ? "border-primary bg-tint" : "hover:bg-muted",
                    )}
                  >
                    <UserRound className="size-5 text-brand" aria-hidden="true" />
                    <span className="flex flex-col">
                      <span className="font-medium">{u.name}</span>
                      <span className="text-xs capitalize text-muted-foreground">{u.role}</span>
                    </span>
                  </button>
                ))}
              </div>
              <Field data-invalid={!!error}>
                <FieldLabel htmlFor="login-pin">PIN</FieldLabel>
                <Input
                  ref={pinRef}
                  id="login-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  aria-invalid={!!error}
                  disabled={!selected}
                  autoComplete="off"
                />
                {error ? <FieldError>{error}</FieldError> : null}
                <FieldDescription>Roles are a convenience, not strong security.</FieldDescription>
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="mt-6 flex gap-2">
            <Button type="button" variant="outline" size="lg" onClick={lock}>
              <Lock data-icon="inline-start" />
              Lock
            </Button>
            <Button type="submit" size="lg" className="flex-1" disabled={!selected || pin.length < 4 || busy}>
              Sign in
            </Button>
          </CardFooter>
        </form>
      </Card>
    </AuthFrame>
  )
}

export function LoadingScreen({ message = "Loading…" }: { message?: string }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-brand p-4 text-white">
      <Logo inverted />
      <p className="flex items-center gap-2 text-sm text-white/80">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        {message}
      </p>
    </main>
  )
}

export function UnsupportedScreen() {
  return (
    <AuthFrame>
      <Alert variant="destructive" className="bg-white">
        <AlertTriangle />
        <AlertTitle>This browser is not supported</AlertTitle>
        <AlertDescription>
          Secure storage (IndexedDB and Web Crypto) is unavailable. Use a current version of Chrome, Edge, Firefox or
          Safari, and avoid private browsing mode.
        </AlertDescription>
      </Alert>
    </AuthFrame>
  )
}
