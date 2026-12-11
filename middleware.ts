import { rewrite, ipAddress } from '@vercel/edge'

/**
 * Vercel hosts the web only. Every /api request is proxied to the API box, whose address is the
 * PINKSHEET_API_ORIGIN environment variable in the Vercel project (for example https://api.example.com).
 * The box answers /api only to this proxy: each request carries PINKSHEET_PROXY_SECRET in x-pinksheet-proxy,
 * and the visitor's address in x-pinksheet-client-ip so the box's rate limits apply per visitor rather than
 * to Vercel as a whole. Whatever a visitor sent in those two headers is dropped first.
 * Browsers only ever talk to Vercel, so the box's address never enters the page or this repository.
 * The rewrite streams, so the Server Sent Events at /api/stream pass through unchanged.
 */
export const config = { matcher: '/api/:path*' }

export default function middleware(request: Request) {
  const origin = process.env.PINKSHEET_API_ORIGIN
  const secret = process.env.PINKSHEET_PROXY_SECRET
  if (!origin || !secret) return new Response(JSON.stringify({ error: 'API proxy is not configured' }), { status: 503, headers: { 'content-type': 'application/json' } })
  const url = new URL(request.url)
  const headers = new Headers(request.headers)
  headers.delete('x-pinksheet-proxy'); headers.delete('x-pinksheet-client-ip')
  headers.set('x-pinksheet-proxy', secret)
  const ip = ipAddress(request) ?? request.headers.get('x-real-ip')
  if (ip) headers.set('x-pinksheet-client-ip', ip)
  return rewrite(new URL(url.pathname + url.search, origin), { request: { headers } })
}
