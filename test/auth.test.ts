import { describe, expect, it } from "vitest";
import { can, permissionsFor } from "../src/auth/rbac";
import { profiles, setup, signToken } from "./helpers/setup";

describe("Clerk session verification (real RS256 verification)", () => {
  it("rejects requests without a bearer token", async () => {
    const { request } = setup();
    const res = await request("/api/me");
    expect(res.status).toBe(401);
    expect(((await res.json()) as any).error.code).toBe("unauthenticated");
  });

  it("rejects malformed tokens", async () => {
    const { request } = setup();
    expect((await request("/api/me", { token: "not.a.jwt" })).status).toBe(401);
    expect((await request("/api/me", { headers: { authorization: "Basic abc" } })).status).toBe(401);
  });

  it("rejects tokens signed with a foreign key (forged signature)", async () => {
    const { request } = setup();
    const res = await request("/api/me", { token: signToken({ sub: "user_x" }, { foreignKey: true }) });
    expect(res.status).toBe(401);
    expect(((await res.json()) as any).error.code).toBe("invalid_session");
  });

  it("rejects expired tokens with a session_expired code", async () => {
    const { request } = setup();
    const now = Math.floor(Date.now() / 1000);
    const res = await request("/api/me", { token: signToken({ sub: "user_x", exp: now - 120, iat: now - 300, nbf: now - 300 }) });
    expect(res.status).toBe(401);
    expect(((await res.json()) as any).error.code).toBe("session_expired");
  });

  it("rejects tokens not yet valid (nbf in the future)", async () => {
    const { request } = setup();
    const now = Math.floor(Date.now() / 1000);
    expect((await request("/api/me", { token: signToken({ sub: "u", nbf: now + 600, iat: now + 600, exp: now + 900 }) })).status).toBe(401);
  });

  it("rejects the wrong issuer", async () => {
    const { request } = setup();
    expect((await request("/api/me", { token: signToken({ sub: "u", iss: "https://evil.clerk.accounts.dev" }) })).status).toBe(401);
  });

  it("rejects an unauthorized party (azp) and a missing azp", async () => {
    const { request } = setup();
    expect((await request("/api/me", { token: signToken({ sub: "u", azp: "https://evil.example" }) })).status).toBe(401);
    expect((await request("/api/me", { token: signToken({ sub: "u", azp: undefined }) })).status).toBe(401);
  });

  it("returns 503 when auth is not configured instead of trusting tokens", async () => {
    const { request } = setup({ env: { CLERK_JWT_KEY: undefined, CLERK_SECRET_KEY: undefined } });
    const res = await request("/api/me", { token: signToken({ sub: "u" }) });
    expect(res.status).toBe(503);
  });

  it("accepts a valid token and maps identity to an ADABAYA learner", async () => {
    const { request, raw } = setup();
    const res = await request("/api/me", { token: signToken({ sub: "user_new" }) });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.user.role).toBe("learner");
    expect(body.consent.required).toBe(true);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const n = raw.prepare("SELECT COUNT(*) AS n FROM users WHERE clerk_user_id='user_new'").get() as { n: number };
    expect(n.n).toBe(1);
    // Second request reuses the same user.
    await request("/api/me", { token: signToken({ sub: "user_new" }) });
    expect((raw.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number }).n).toBe(1);
  });

  it("ignores role claims supplied in the token", async () => {
    const { request } = setup();
    const res = await request("/api/me", { token: signToken({ sub: "user_claims", role: "administrator", metadata: { role: "administrator" } }) });
    expect(((await res.json()) as any).user.role).toBe("learner");
  });

  it("bootstraps the founder as administrator only with a verified bootstrap email", async () => {
    profiles.set("user_founder", { email: "founder@example.com", emailVerified: true, displayName: "Founder" });
    profiles.set("user_unverified", { email: "founder@example.com", emailVerified: false, displayName: "Impostor" });
    const { request } = setup();
    const a = (await (await request("/api/me", { token: signToken({ sub: "user_founder" }) })).json()) as any;
    expect(a.user.role).toBe("administrator");
    const b = (await (await request("/api/me", { token: signToken({ sub: "user_unverified" }) })).json()) as any;
    expect(b.user.role).toBe("learner");
  });

  it("blocks suspended accounts", async () => {
    const { request, raw, user } = setup();
    const u = await user("user_s");
    raw.prepare("UPDATE users SET status='suspended' WHERE id=?").run(u.id);
    const res = await request("/api/me", { token: u.token });
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).error.code).toBe("account_suspended");
  });
});

describe("RBAC", () => {
  it("grants least privilege per role", () => {
    expect(permissionsFor("learner")).toEqual(["learn:self", "agent:learner_support"]);
    expect(can({ role: "educator", status: "active" }, "content:draft")).toBe(true);
    expect(can({ role: "educator", status: "active" }, "content:review")).toBe(false);
    expect(can({ role: "reviewer", status: "active" }, "content:review")).toBe(true);
    expect(can({ role: "reviewer", status: "active" }, "users:manage")).toBe(false);
    expect(can({ role: "operator", status: "active" }, "ops:read")).toBe(true);
    expect(can({ role: "operator", status: "active" }, "users:manage")).toBe(false);
    expect(can({ role: "administrator", status: "active" }, "users:manage")).toBe(true);
    expect(can({ role: "administrator", status: "suspended" }, "users:manage")).toBe(false);
  });

  it("enforces role restrictions on admin and workspace endpoints", async () => {
    const { request, user } = setup();
    const learner = await user("l1", "learner");
    const educator = await user("e1", "educator");
    const operator = await user("o1", "operator");
    const admin = await user("a1", "administrator");

    for (const path of ["/api/admin/users", "/api/admin/overview", "/api/workspace/materials", "/api/admin/programs", "/api/catalog/lessons"]) {
      expect((await request(path, { token: learner.token })).status, path).toBe(403);
    }
    expect((await request("/api/admin/users", { token: educator.token })).status).toBe(403);
    expect((await request("/api/workspace/materials", { token: educator.token })).status).toBe(200);
    expect((await request("/api/admin/overview", { token: operator.token })).status).toBe(200);
    expect((await request("/api/admin/users", { token: operator.token })).status).toBe(403);
    expect((await request("/api/admin/users", { token: admin.token })).status).toBe(200);
  });

  it("lets admins change roles but never removes the last administrator", async () => {
    const { request, user } = setup();
    const admin = await user("a1", "administrator");
    const target = await user("t1", "learner");
    const res = await request(`/api/admin/users/${target.id}`, { method: "PATCH", token: admin.token, json: { role: "educator" } });
    expect(res.status).toBe(200);
    expect(((await (await request("/api/me", { token: target.token })).json()) as any).user.role).toBe("educator");

    const self = await request(`/api/admin/users/${admin.id}`, { method: "PATCH", token: admin.token, json: { role: "learner" } });
    expect(self.status).toBe(409);
    const invalid = await request(`/api/admin/users/${target.id}`, { method: "PATCH", token: admin.token, json: { role: "superuser" } });
    expect(invalid.status).toBe(422);
  });
});
