// Shared proxy helper used by multiple edge function backends.
// Fetches a target URL, strips frame-blocking headers, and rewrites HTML
// links (href/src/action) so navigations continue routing through the
// same backend.

export interface ProxyOptions {
  backend: string
  userAgent: string
}

const HTML_ATTR_PATTERN =
  /\b(href|src|action|formaction|poster|data)\s*=\s*("([^"]*)"|'([^']*)')/gi

const FRAME_BLOCKING_HEADERS = new Set([
  "x-frame-options",
  "content-security-policy",
  "content-security-policy-report-only",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy",
])

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
])

function rewriteUrl(raw: string, base: URL, backend: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  if (/^(data:|blob:|mailto:|javascript:|tel:|#)/i.test(trimmed)) return raw
  try {
    const absolute = new URL(trimmed, base).toString()
    return `/proxy/${backend}?url=${encodeURIComponent(absolute)}`
  } catch {
    return raw
  }
}

function rewriteHtml(html: string, base: URL, backend: string): string {
  return html.replace(HTML_ATTR_PATTERN, (match, attr, _full, dq, sq) => {
    const value = dq ?? sq ?? ""
    const rewritten = rewriteUrl(value, base, backend)
    if (rewritten === value) return match
    const quote = dq !== undefined ? '"' : "'"
    return `${attr}=${quote}${rewritten}${quote}`
  })
}

export async function proxyRequest(
  req: Request,
  opts: ProxyOptions,
): Promise<Response> {
  const incoming = new URL(req.url)
  const target = incoming.searchParams.get("url")

  if (!target) {
    return new Response(
      "Missing ?url= parameter. Usage: /proxy/" +
        opts.backend +
        "?url=https://example.com",
      { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } },
    )
  }

  let targetUrl: URL
  try {
    targetUrl = new URL(target)
  } catch {
    return new Response("Invalid target URL", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  }

  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    return new Response("Only http(s) targets are supported", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  }

  const forwardHeaders = new Headers()
  forwardHeaders.set("user-agent", opts.userAgent)
  const accept = req.headers.get("accept")
  if (accept) forwardHeaders.set("accept", accept)
  const acceptLang = req.headers.get("accept-language")
  if (acceptLang) forwardHeaders.set("accept-language", acceptLang)

  let upstream: Response
  try {
    upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers: forwardHeaders,
      body:
        req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
      redirect: "follow",
    })
  } catch (err) {
    return new Response(
      `Upstream fetch failed: ${err instanceof Error ? err.message : "unknown"}`,
      { status: 502, headers: { "content-type": "text/plain; charset=utf-8" } },
    )
  }

  const outHeaders = new Headers()
  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (FRAME_BLOCKING_HEADERS.has(lower)) return
    if (HOP_BY_HOP.has(lower)) return
    if (lower === "set-cookie") return
    if (lower === "location") {
      outHeaders.set(key, rewriteUrl(value, targetUrl, opts.backend))
      return
    }
    outHeaders.set(key, value)
  })

  const contentType = upstream.headers.get("content-type") ?? ""
  if (contentType.includes("text/html")) {
    const body = await upstream.text()
    const finalUrl = new URL(upstream.url || targetUrl.toString())
    const rewritten = rewriteHtml(body, finalUrl, opts.backend)
    outHeaders.set("content-type", contentType)
    return new Response(rewritten, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    })
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  })
}
