import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLERK_JS_MAJOR, CLERK_UI_MAJOR, clerkScriptUrls, isCompatibleClerkJs, majorOf } from "../src/auth/clerk-frontend";
import { setup } from "./helpers/setup";

const appJs = readFileSync(join(__dirname, "..", "public", "static", "app.js"), "utf8");

describe("Clerk Core 3 frontend configuration (regression: 'outdated version of Clerk')", () => {
  it("pins ClerkJS 6 and Clerk UI 1 (Core 3), never Core 2", () => {
    expect(CLERK_JS_MAJOR).toBe(6);
    expect(CLERK_UI_MAJOR).toBe(1);
    const urls = clerkScriptUrls("https://clerk.adabaya.biz.id/");
    expect(urls.clerkJs).toBe("https://clerk.adabaya.biz.id/npm/@clerk/clerk-js@6/dist/clerk.browser.js");
    expect(urls.clerkUi).toBe("https://clerk.adabaya.biz.id/npm/@clerk/ui@1/dist/ui.browser.js");
  });

  it("rejects the outdated ClerkJS version that caused the production error", () => {
    expect(isCompatibleClerkJs("5.128.3")).toBe(false); // the version production was loading
    expect(isCompatibleClerkJs("4.73.14")).toBe(false);
    expect(isCompatibleClerkJs("6.50.1")).toBe(true);
    expect(isCompatibleClerkJs("garbage")).toBe(false);
    expect(majorOf("6.50.1")).toBe(6);
  });

  it("app pages load both Core 3 bundles from the Clerk Frontend API and no Core 2 bundle", async () => {
    const { request } = setup();
    const html = await (await request("/app")).text();
    expect(html).toContain("/npm/@clerk/clerk-js@6/dist/clerk.browser.js");
    expect(html).toContain("/npm/@clerk/ui@1/dist/ui.browser.js");
    expect(html).toContain('data-clerk-publishable-key="pk_test_x"');
    expect(html).toContain('data-clerk-js-major="6"');
    expect(html).not.toMatch(/clerk-js@[0-5][^0-9]/);
  });

  it("public pages do not load Clerk at all", async () => {
    const { request } = setup();
    expect(await (await request("/")).text()).not.toContain("clerk-js@");
  });

  it("never exposes the Clerk secret key in rendered HTML", async () => {
    const { request } = setup({ env: { CLERK_SECRET_KEY: "sk_live_must_never_leak" } });
    for (const path of ["/", "/app", "/privasi"]) {
      expect(await (await request(path)).text()).not.toContain("sk_live_must_never_leak");
    }
  });

  it("app.js uses the Core 3 vanilla-JS initialisation and API", () => {
    expect(appJs).toContain("ui: { ClerkUI: window.__internal_ClerkUICtor }");
    expect(appJs).toMatch(/clerk_offline|ClerkOfflineError/); // Core 3 getToken offline error
    expect(appJs).toContain('throw new Error("clerk_outdated")'); // runtime version guard
    // Removed Core 2 redirect props must not be used.
    expect(appJs).not.toMatch(/afterSignInUrl|afterSignUpUrl/);
    // Core 3 SignIn/SignUp routing is "path" | "hash".
    expect(appJs).not.toContain('routing: "virtual"');
  });
});

describe("CSP allows Clerk Core 3 + bot/fraud protection (production console showed these blocked)", () => {
  it("permits Clerk FAPI, Turnstile and *.protect.clerk.com per Clerk's CSP guide", async () => {
    const { request } = setup();
    const csp = (await request("/app")).headers.get("content-security-policy")!;
    const directive = (name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) ?? "";
    expect(directive("script-src")).toContain("https://clerk.test.adabaya.biz.id");
    expect(directive("script-src")).toContain("https://challenges.cloudflare.com");
    expect(directive("script-src")).toContain("https://*.protect.clerk.com");
    expect(directive("connect-src")).toContain("https://*.protect.clerk.com:*");
    expect(directive("frame-src")).toContain("https://*.protect.clerk.com");
    expect(directive("worker-src")).toBe("worker-src 'self' blob:");
    expect(directive("img-src")).toContain("https://img.clerk.com");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(directive("script-src")).not.toContain("'unsafe-inline'");
  });
});
