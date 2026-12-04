import type { Bindings } from "../env";

function clerkOrigin(env?: Bindings): string | null {
  const raw = env?.CLERK_FRONTEND_API;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(env?: Bindings): string {
  // Hosts follow Clerk's CSP guide: FAPI, Cloudflare Turnstile, and Clerk abuse/fraud protection
  // (*.protect.clerk.com — connect-src needs `:*` because it is served on non-443 ports).
  const clerk = clerkOrigin(env);
  const extScript = clerk ? ` ${clerk} https://challenges.cloudflare.com https://*.protect.clerk.com` : "";
  const extConnect = clerk ? ` ${clerk} https://*.protect.clerk.com:*` : "";
  // Cloudflare Web Analytics beacon is injected by the zone at the edge; allow it explicitly.
  const cfAnalyticsScript = " https://static.cloudflareinsights.com";
  const cfAnalyticsConnect = " https://cloudflareinsights.com";
  const extFrame = clerk ? " https://challenges.cloudflare.com https://*.protect.clerk.com" : "";
  return [
    "default-src 'self'",
    `script-src 'self'${extScript}${cfAnalyticsScript}`,
    `connect-src 'self'${extConnect}${cfAnalyticsConnect}`,
    "img-src 'self' data: https://img.clerk.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `frame-src 'self'${extFrame}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function applySecurityHeaders(headers: Headers, env?: Bindings): void {
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-frame-options", "DENY");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  headers.set("cross-origin-opener-policy", "same-origin-allow-popups");
  headers.set("content-security-policy", contentSecurityPolicy(env));
  if (env?.APP_ENV === "production") {
    headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  }
}
