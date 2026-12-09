import { rewrite } from '@vercel/edge'

/**
 * Vercel hosts the web only. Every /api request is proxied to the API box, whose address is the
 * PINKSHEET_API_ORIGIN environment variable in the Vercel project (for example https://api.example.com).
 * Browsers only ever talk to Vercel, so the box's address never enters the page or this repository.
 * The rewrite streams, so the Server Sent Events at /api/stream pass through unchanged.
 */
export const config = { matcher: '/api/:path*' }

export default function middleware(request: Request) {
  const origin = process.env.PINKSHEET_API_ORIGIN
  if (!origin) return new Response(JSON.stringify({ error: 'PINKSHEET_API_ORIGIN is not set on this deployment' }), { status: 503, headers: { 'content-type': 'application/json' } })
  const url = new URL(request.url)
  return rewrite(new URL(url.pathname + url.search, origin))
}
