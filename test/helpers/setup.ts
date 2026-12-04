import { generateKeyPairSync, createSign } from "node:crypto";
import { createApp } from "../../src/app";
import type { IdentityService } from "../../src/auth/clerk";
import { verifyClerkSession } from "../../src/auth/clerk";
import { WorkersAIProvider } from "../../src/ai/provider";
import type { Bindings } from "../../src/env";
import type { Role } from "../../src/auth/rbac";
import { createTestD1 } from "./d1";

export const ISSUER = "https://clerk.test.adabaya.biz.id";
export const ORIGIN = "https://adabaya.biz.id";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const PUBLIC_PEM = publicKey.export({ type: "spki", format: "pem" }).toString();
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Signs a Clerk-shaped RS256 session JWT with the test key (or a foreign key to simulate forgery). */
export function signToken(claims: Record<string, unknown>, opts: { foreignKey?: boolean } = {}): string {
  const now = Math.floor(Date.now() / 1000);
  // Real Clerk session tokens carry the session category header `cat`.
  const header = { alg: "RS256", typ: "JWT", kid: "ins_test", cat: "cl_B7d4PD111AAA" };
  const payload = { iss: ISSUER, azp: ORIGIN, sid: "sess_test", iat: now - 5, nbf: now - 5, exp: now + 60, ...claims };
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signer = createSign("RSA-SHA256");
  signer.update(input);
  const sig = signer.sign(opts.foreignKey ? other.privateKey : privateKey);
  return `${input}.${b64url(sig)}`;
}

export type AiCall = { model: string; input: unknown };

export function makeAI(responder: (model: string, input: any) => unknown | Promise<unknown>) {
  const calls: AiCall[] = [];
  const ai = {
    async run(model: string, input: unknown) {
      calls.push({ model, input });
      return responder(model, input);
    },
  };
  return { ai: ai as unknown as Ai, calls };
}

export const profiles = new Map<string, { email: string; emailVerified: boolean; displayName: string }>();

/** Real cryptographic verification; only the Clerk Backend API profile lookup is stubbed. */
export const testIdentity: IdentityService = {
  verify: verifyClerkSession,
  async loadProfile(id) {
    return profiles.get(id) ?? { email: `${id}@example.com`, emailVerified: true, displayName: `User ${id}` };
  },
  async deleteIdentity() {
    return true;
  },
};

export function setup(opts: { ai?: Ai; env?: Partial<Bindings>; search?: any } = {}) {
  const { d1, raw } = createTestD1();
  const env: Bindings = {
    DB: d1,
    AI: opts.ai,
    APP_ENV: "test",
    APP_ORIGIN: ORIGIN,
    CLERK_PUBLISHABLE_KEY: "pk_test_x",
    CLERK_FRONTEND_API: ISSUER,
    CLERK_AUTHORIZED_PARTIES: ORIGIN,
    CLERK_JWT_KEY: PUBLIC_PEM,
    AI_MODEL_PRIMARY: "@cf/test/primary",
    AI_MODEL_FALLBACK: "@cf/test/fallback",
    AI_DAILY_LIMIT_GLOBAL: "100",
    AI_DAILY_LIMIT_PER_USER: "10",
    AI_TIMEOUT_MS: "2000",
    CONSENT_VERSION: "2026-12",
    BOOTSTRAP_ADMIN_EMAILS: "founder@example.com",
    ...opts.env,
  };
  const app = createApp({ identity: testIdentity, provider: (e) => new WorkersAIProvider(e), search: opts.search });

  const request = (path: string, init: RequestInit & { token?: string; json?: unknown } = {}) => {
    const headers = new Headers(init.headers);
    if (init.token) headers.set("authorization", `Bearer ${init.token}`);
    let body = init.body;
    if (init.json !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(init.json);
    }
    return app.request(`${ORIGIN}${path}`, { ...init, headers, body }, env);
  };

  /** Creates a user via the real auth path, optionally assigns a role and consent. */
  async function user(sub: string, role: Role = "learner", consent = true) {
    const token = signToken({ sub });
    const res = await request("/api/me", { token });
    if (res.status !== 200) throw new Error(`user setup failed ${res.status} ${await res.text()}`);
    raw.prepare("UPDATE users SET role = ? WHERE clerk_user_id = ?").run(role, sub);
    if (consent) raw.prepare("UPDATE users SET consent_at = datetime('now'), consent_version = '2026-12' WHERE clerk_user_id = ?").run(sub);
    const row = raw.prepare("SELECT id FROM users WHERE clerk_user_id = ?").get(sub) as { id: string };
    return { token, id: row.id };
  }

  return { app, env, request, raw, user };
}

export const json = (o: unknown) => JSON.stringify(o);
export const aiChoice = (content: string) => ({ choices: [{ message: { role: "assistant", content } }] });
