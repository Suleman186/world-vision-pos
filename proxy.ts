import { NextResponse, type NextRequest } from "next/server"

// Set ALLOWED_HOST (e.g. "pos.example.com", comma-separated for several) to block every other hostname,
// such as the default *.vercel.app address, once a custom domain behind Cloudflare Access is in place.
export function proxy(request: NextRequest) {
  const allowed = process.env.ALLOWED_HOST?.trim()
  if (!allowed) return NextResponse.next()

  const host = (request.headers.get("host") ?? "").toLowerCase()
  const hostname = host.split(":")[0]
  const permitted = allowed
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
    .some((h) => h === host || h === hostname)

  if (!permitted) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: { "Content-Type": "text/plain", "X-Robots-Tag": "noindex, nofollow" },
    })
  }
  return NextResponse.next()
}

export const config = {
  matcher: "/:path*",
}
