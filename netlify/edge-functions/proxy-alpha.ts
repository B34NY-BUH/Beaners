import type { Config, Context } from "@netlify/edge-functions"
import { proxyRequest } from "../lib/proxy.ts"

export default async (req: Request, _context: Context) => {
  return proxyRequest(req, {
    backend: "alpha",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  })
}

export const config: Config = {
  path: "/proxy/alpha",
}
