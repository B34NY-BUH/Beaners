import type { Config, Context } from "@netlify/edge-functions"
import { proxyRequest } from "../lib/proxy.ts"

export default async (req: Request, _context: Context) => {
  return proxyRequest(req, {
    backend: "bravo",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) " +
      "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 " +
      "Mobile/15E148 Safari/604.1",
  })
}

export const config: Config = {
  path: "/proxy/bravo",
}
