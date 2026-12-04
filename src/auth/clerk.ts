import { createClerkClient, verifyToken } from "@clerk/backend";
import type { MiddlewareHandler } from "hono";
import type { AppEnv, Bindings } from "../env";
import { findUserByClerkId, insertUser, logEvent } from "../db/repo";
import { HttpError } from "../lib/http";
import type { Role } from "./rbac";

export type SessionClaims = { sub: string; sid?: string; azp?: string; exp: number; iss: string };

export type ClerkProfile = { email: string | null; emailVerified: boolean; displayName: string };

export interface IdentityService {
  verify(token: string, env: Bindings): Promise<SessionClaims>;
  loadProfile(clerkUserId: string, env: Bindings): Promise<ClerkProfile | null>;
  deleteIdentity(clerkUserId: string, env: Bindings): Promise<boolean>;
}

function authorizedParties(env: Bindings): string[] {
  return (env.CLERK_AUTHORIZED_PARTIES ?? env.APP_ORIGIN ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

/**
 * Verifies a Clerk session JWT: RS256 signature (networkless with CLERK_JWT_KEY, or JWKS via
 * CLERK_SECRET_KEY), issuer, exp/nbf with 5s skew, and authorized party (azp). Never just decodes.
 */
export async function verifyClerkSession(token: string, env: Bindings): Promise<SessionClaims> {
  const issuer = env.CLERK_FRONTEND_API?.replace(/\/$/, "");
  const parties = authorizedParties(env);
  if (!issuer || parties.length === 0 || (!env.CLERK_JWT_KEY && !env.CLERK_SECRET_KEY)) {
    throw new HttpError(503, "auth_not_configured", "Autentikasi belum dikonfigurasi di server.");
  }
  // The public `verifyToken` export throws a TokenVerificationError on failure and returns the
  // verified payload on success (signature, iss, azp, exp, nbf, iat are all checked by Clerk).
  let payload: unknown;
  try {
    payload = await verifyToken(token, {
      jwtKey: env.CLERK_JWT_KEY || undefined,
      secretKey: env.CLERK_SECRET_KEY || undefined,
      issuer,
      authorizedParties: parties,
      clockSkewInMs: 5000,
    });
  } catch (err) {
    const reason = String((err as { reason?: string })?.reason ?? "");
    if (reason.includes("expired")) throw new HttpError(401, "session_expired", "Sesi Anda telah berakhir. Silakan masuk kembali.");
    if (reason.includes("jwk-failed-to-load") || reason.includes("jwk-remote")) {
      console.warn("clerk_jwks_unavailable", reason);
      throw new HttpError(503, "auth_unavailable", "Layanan autentikasi sementara tidak tersedia.");
    }
    throw new HttpError(401, "invalid_session", "Sesi tidak valid. Silakan masuk kembali.");
  }
  const claims = (payload ?? {}) as Partial<SessionClaims> & { sts?: string };
  // Strict: a browser session token must name an allowed authorized party.
  if (!claims.sub || !claims.azp || !parties.includes(claims.azp.replace(/\/$/, ""))) {
    throw new HttpError(401, "invalid_session", "Sesi tidak valid. Silakan masuk kembali.");
  }
  if (claims.sts === "pending") throw new HttpError(401, "session_pending", "Sesi belum aktif sepenuhnya.");
  return claims as SessionClaims;
}

export const clerkIdentityService: IdentityService = {
  verify: verifyClerkSession,
  async loadProfile(clerkUserId, env) {
    if (!env.CLERK_SECRET_KEY) return null;
    try {
      const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });
      const u = await clerk.users.getUser(clerkUserId);
      const primary = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId) ?? u.emailAddresses[0];
      const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
      return {
        email: primary?.emailAddress?.toLowerCase() ?? null,
        emailVerified: primary?.verification?.status === "verified",
        displayName: name || primary?.emailAddress?.split("@")[0] || "Peserta",
      };
    } catch {
      return null;
    }
  },
  async deleteIdentity(clerkUserId, env) {
    if (!env.CLERK_SECRET_KEY) return false;
    try {
      await createClerkClient({ secretKey: env.CLERK_SECRET_KEY }).users.deleteUser(clerkUserId);
      return true;
    } catch {
      return false;
    }
  },
};

function bearer(header: string | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/.exec(header.trim());
  return m ? m[1] : null;
}

/**
 * API authentication. Only the Authorization header is accepted (no cookie auth on the API),
 * which removes CSRF exposure for state-changing endpoints.
 */
export function requireAuth(identity: IdentityService): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = bearer(c.req.header("authorization"));
    if (!token) throw new HttpError(401, "unauthenticated", "Silakan masuk untuk melanjutkan.");
    const claims = await identity.verify(token, c.env);
    const db = c.env.DB;
    let user = await findUserByClerkId(db, claims.sub);
    if (!user) {
      const profile = await identity.loadProfile(claims.sub, c.env);
      const bootstrap = (c.env.BOOTSTRAP_ADMIN_EMAILS ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const role: Role =
        profile?.email && profile.emailVerified && bootstrap.includes(profile.email) ? "administrator" : "learner";
      user = await insertUser(db, {
        clerkUserId: claims.sub,
        email: profile?.email ?? null,
        displayName: profile?.displayName ?? "Peserta",
        role,
      });
      await logEvent(db, { actorId: user.id, type: "user.created", entity: "user", entityId: user.id, detail: { role } });
    }
    if (user.status === "deleted") throw new HttpError(403, "account_deleted", "Akun ini telah dihapus.");
    if (user.status !== "active") throw new HttpError(403, "account_suspended", "Akun Anda sedang ditangguhkan.");
    c.set("user", user);
    await next();
  };
}
