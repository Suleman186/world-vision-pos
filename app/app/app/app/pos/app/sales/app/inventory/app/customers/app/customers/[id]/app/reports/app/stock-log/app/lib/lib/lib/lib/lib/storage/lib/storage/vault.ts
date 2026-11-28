import {
  PBKDF2_ITERATIONS,
  decryptJson,
  deriveKey,
  encryptJson,
  fromBase64,
  randomBytes,
  toBase64,
  type EncryptedPayload,
} from "./crypto"

const DB_NAME = "world-vision-pos"
const STORE = "vault"
const META_KEY = "meta"
const DATA_KEY = "data"

export interface VaultMeta {
  salt: string
  iterations: number
  createdAt: string
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result as T | undefined)
    req.onerror = () => reject(req.error)
  }).finally(() => db.close()) as Promise<T | undefined>
}

async function idbPutMany(entries: [string, unknown][]): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    const store = tx.objectStore(STORE)
    for (const [key, value] of entries) store.put(value, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

export async function vaultExists(): Promise<boolean> {
  const meta = await idbGet<VaultMeta>(META_KEY)
  return Boolean(meta)
}

export async function createVault<T>(passphrase: string, data: T): Promise<CryptoKey> {
  const salt = randomBytes(16)
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS)
  const payload = await encryptJson(key, data)
  const meta: VaultMeta = { salt: toBase64(salt), iterations: PBKDF2_ITERATIONS, createdAt: new Date().toISOString() }
  await idbPutMany([
    [META_KEY, meta],
    [DATA_KEY, payload],
  ])
  return key
}

export async function unlockVault<T>(passphrase: string): Promise<{ key: CryptoKey; data: T }> {
  const meta = await idbGet<VaultMeta>(META_KEY)
  const payload = await idbGet<EncryptedPayload>(DATA_KEY)
  if (!meta || !payload) throw new Error("No encrypted data found in this browser.")
  const key = await deriveKey(passphrase, fromBase64(meta.salt), meta.iterations)
  try {
    const data = await decryptJson<T>(key, payload)
    return { key, data }
  } catch {
    throw new Error("Incorrect passphrase.")
  }
}

export async function saveVault<T>(key: CryptoKey, data: T): Promise<void> {
  const payload = await encryptJson(key, data)
  await idbPutMany([[DATA_KEY, payload]])
}

export async function rekeyVault<T>(newPassphrase: string, data: T): Promise<CryptoKey> {
  return createVault(newPassphrase, data)
}

export async function eraseVault(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => resolve()
  })
}

export interface BackupFile {
  format: "world-vision-backup"
  version: 1
  createdAt: string
  salt: string
  iterations: number
  payload: EncryptedPayload
}

export async function createEncryptedBackup<T>(passphrase: string, data: T): Promise<BackupFile> {
  const salt = randomBytes(16)
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS)
  const payload = await encryptJson(key, data)
  return {
    format: "world-vision-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    salt: toBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    payload,
  }
}

export async function readEncryptedBackup<T>(file: BackupFile, passphrase: string): Promise<T> {
  if (file?.format !== "world-vision-backup" || !file.payload) throw new Error("This is not a World Vision backup file.")
  const iterations = Math.max(100_000, Math.min(5_000_000, Number(file.iterations) || PBKDF2_ITERATIONS))
  const key = await deriveKey(passphrase, fromBase64(file.salt), iterations)
  try {
    return await decryptJson<T>(key, file.payload)
  } catch {
    throw new Error("Incorrect backup passphrase or damaged file.")
  }
}
