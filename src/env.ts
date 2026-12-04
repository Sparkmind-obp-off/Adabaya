import type { AppUser } from "./auth/rbac";

/** Cloudflare bindings and configuration. Secrets are set with `wrangler secret put`, never committed. */
export type Bindings = {
  DB: D1Database;
  AI?: Ai;
  ASSETS?: Fetcher;

  // Public configuration (wrangler.toml [vars])
  APP_ENV?: string;
  APP_ORIGIN?: string;
  CLERK_PUBLISHABLE_KEY?: string;
  CLERK_FRONTEND_API?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  AI_MODEL_PRIMARY?: string;
  AI_MODEL_FALLBACK?: string;
  AI_DAILY_LIMIT_GLOBAL?: string;
  AI_DAILY_LIMIT_PER_USER?: string;
  AI_TIMEOUT_MS?: string;
  CONSENT_VERSION?: string;

  // Secrets
  CLERK_SECRET_KEY?: string;
  CLERK_JWT_KEY?: string;
  BOOTSTRAP_ADMIN_EMAILS?: string;
  TAVILY_API_KEY?: string;
};

export type Variables = {
  user: AppUser;
  requestId: string;
};

export type AppEnv = { Bindings: Bindings; Variables: Variables };
