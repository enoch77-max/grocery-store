export function configuredOrigins(): string[] { return (process.env.SITE_ORIGINS ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean); }
export function isPreviewHost(host: string): boolean { const h = host.toLowerCase(); return /(^|\.)(arena\.(ai|com|site)|e2b\.(app|dev)|vercel\.app)$/.test(h) || h === "localhost" || h === "127.0.0.1" || h.startsWith("127.0.0.1:") || h.startsWith("localhost:"); }
export function embeddedCookies(request?: Request): boolean { if (process.env.SITE_EMBEDDED_PREVIEW === "1") return true; try { return isPreviewHost(request?.headers.get("host") ?? new URL(request?.url ?? "http://localhost").host); } catch { return false; } }
export function originAllowed(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) { const ref = request.headers.get("referer"); if (!ref) return true; try { return originAllowed(new Request(request.url, { method: "GET", headers: { origin: new URL(ref).origin } })); } catch { return false; } }
  if (origin === "null") return false;
  try { const allowed = new Set(configuredOrigins()); if (process.env.NEXT_PUBLIC_SITE_URL) allowed.add(process.env.NEXT_PUBLIC_SITE_URL.trim().replace(/\/$/, "")); allowed.add(new URL(request.url).origin); allowed.add(`https://${request.headers.get("host")}`); allowed.add(`http://${request.headers.get("host")}`); return allowed.has(origin); } catch { return false; }
}
