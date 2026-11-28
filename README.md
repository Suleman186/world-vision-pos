# World Vision POS

A point-of-sale and inventory system for World Vision eyewear, built with Next.js, React and Tailwind CSS.

## Features
- POS with cart, held carts, discounts, customer picker and payment methods (Cash, Card, Bank Transfer, Easypaisa, JazzCash)
- Inventory with SKU, brand, frame shape, material, size, gender and physical location (cabinet / drawer / shelf note)
- Stock adjustments with a full stock log
- Sales history with refunds, partial refunds and void
- Customers with purchase history
- Printable receipts and PDF export
- Reports and dashboard charts
- CSV import and export
- Admin and cashier roles with permissions
- Data stored in the browser, encrypted with a password (Web Crypto, PBKDF2 + AES)
- Optional ALLOWED_HOST env var to lock the app to your own domain

## Getting started
```bash
pnpm install
pnpm dev
```
Open http://localhost:3000

## Build
```bash
pnpm build
pnpm start
```

## Environment variables
- `ALLOWED_HOST` (optional): comma-separated hostnames allowed to access the app, e.g. `pos.example.com`

## Tech stack
Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Base UI, Recharts, jsPDF, PapaParse, Sonner
`````
