import { NextResponse, type NextRequest } from "next/server";

// Next reads the nonce from the forwarded policy and applies it to framework scripts.
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://rpc.testnet.arc.io" + (dev ? " ws: wss:" : ""),
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/((?!api/|_next/|.well-known/|.*\\.[a-zA-Z0-9]+$).*)"] };
