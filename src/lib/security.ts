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
  const clerk = clerkOrigin(env);
  const extScript = clerk ? ` ${clerk} https://challenges.cloudflare.com` : "";
  const extConnect = clerk ? ` ${clerk}` : "";
  return [
    "default-src 'self'",
    `script-src 'self'${extScript}`,
    `connect-src 'self'${extConnect}`,
    "img-src 'self' data: https://img.clerk.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "frame-src https://challenges.cloudflare.com",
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
