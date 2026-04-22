import type { Config, Context } from "@netlify/edge-functions"
import { proxyRequest } from "../lib/proxy.ts"

export default async (req: Request, _context: Context) => {
  return proxyRequest(req, {
    backend: "charlie",
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0",
  })
}

export const config: Config = {
  path: "/proxy/charlie",
}
