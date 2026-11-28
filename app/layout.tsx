import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Toaster } from "@/components/ui/sonner"
import { AppStoreProvider } from "@/components/providers/app-store"
import { VaultGate } from "@/components/providers/vault-gate"
import "./globals.css"

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })

export const metadata: Metadata = {
  title: "World Vision POS",
  description: "Point of sale and inventory for World Vision eyewear.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
  icons: { icon: "/icon.svg" },
}

export const viewport: Viewport = {
  themeColor: "#0B2A5B",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <AppStoreProvider>
          <VaultGate>{children}</VaultGate>
        </AppStoreProvider>
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  )
}
