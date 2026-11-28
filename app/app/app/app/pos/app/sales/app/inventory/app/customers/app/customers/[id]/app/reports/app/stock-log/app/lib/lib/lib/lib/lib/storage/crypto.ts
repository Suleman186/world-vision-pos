export const PBKDF2_ITERATIONS = 600_000

export interface EncryptedPayload {
  iv: string
  ct: string
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function toBase64(bytes: Uint8Array): string {
  let binary = ""
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

export async function deriveKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"])
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  )
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<EncryptedPayload> {
  const iv = randomBytes(12)
  const plaintext = encoder.encode(JSON.stringify(value))
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext)
  return { iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)) }
}

export async function decryptJson<T>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(payload.iv) },
    key,
    fromBase64(payload.ct),
  )
  return JSON.parse(decoder.decode(plaintext)) as T
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`${salt}:${pin}`))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}

export interface StrengthResult {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  acceptable: boolean
}

export function passphraseStrength(passphrase: string): StrengthResult {
  let score = 0
  if (passphrase.length >= 10) score++
  if (passphrase.length >= 14) score++
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(passphrase)).length
  if (classes >= 3) score++
  if (passphrase.length >= 18 || (classes === 4 && passphrase.length >= 12)) score++
  if (/^(.)\1+$/.test(passphrase) || /password|123456|qwerty|worldvision/i.test(passphrase)) score = Math.min(score, 1)
  const capped = Math.min(4, score) as StrengthResult["score"]
  const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"]
  return { score: capped, label: labels[capped], acceptable: passphrase.length >= 10 && capped >= 2 }
}
