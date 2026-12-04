import versions from "./clerk-versions.json";

/**
 * Browser-side Clerk configuration (Core 3).
 *
 * Core 3 for vanilla JavaScript loads two bundles from the instance's Frontend API:
 *   - @clerk/clerk-js@6  → `window.Clerk` (auth state, sessions, tokens)
 *   - @clerk/ui@1        → `window.__internal_ClerkUICtor` (prebuilt components)
 * and initialises with `Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } })`.
 *
 * Root cause of the production error "This app uses an outdated version of Clerk": the app
 * pinned `@clerk/clerk-js@5` (Core 2, 5.128.3) and Clerk's Frontend API blocks Core 2 sign-ins.
 */
export const CLERK_JS_MAJOR: number = versions.clerkJsMajor;
export const CLERK_UI_MAJOR: number = versions.clerkUiMajor;
export const MIN_CORE3_CLERK_JS_MAJOR: number = versions.minimumCoreClerkJsMajor;

export function clerkScriptUrls(frontendApi: string): { clerkJs: string; clerkUi: string } {
  const base = new URL(frontendApi).origin;
  return {
    clerkJs: `${base}/npm/@clerk/clerk-js@${CLERK_JS_MAJOR}/dist/clerk.browser.js`,
    clerkUi: `${base}/npm/@clerk/ui@${CLERK_UI_MAJOR}/dist/ui.browser.js`,
  };
}

/** Major version of a semver string ("6.50.1" → 6). Returns NaN for anything unparsable. */
export function majorOf(version: string | null | undefined): number {
  const m = /^v?(\d+)\.\d+\.\d+/.exec(String(version ?? "").trim());
  return m ? Number(m[1]) : Number.NaN;
}

/** True when a loaded ClerkJS version satisfies both the configured major and the Core 3 floor. */
export function isCompatibleClerkJs(loadedVersion: string | null | undefined, requiredMajor = CLERK_JS_MAJOR): boolean {
  const major = majorOf(loadedVersion);
  return Number.isFinite(major) && major >= MIN_CORE3_CLERK_JS_MAJOR && major === requiredMajor;
}
