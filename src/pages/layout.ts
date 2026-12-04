import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import { CLERK_JS_MAJOR, clerkScriptUrls } from "../auth/clerk-frontend";
import type { Bindings } from "../env";

type Html = HtmlEscapedString | Promise<HtmlEscapedString>;

const NAV = [
  ["/tentang", "Tentang"],
  ["/pilar", "Pilar"],
  ["/program", "Program"],
  ["/cara-kerja", "Cara Kerja"],
  ["/faq", "FAQ"],
  ["/kontak", "Kontak"],
] as const;

export const ASSET_VERSION = "20261204c";

/**
 * Clerk Core 3 browser bundles: ClerkJS 6 (creates window.Clerk from the publishable key attribute)
 * and Clerk UI 1 (exposes window.__internal_ClerkUICtor). app.js passes the UI constructor to Clerk.load().
 */
function clerkScript(env: Bindings): Html {
  if (!env.CLERK_PUBLISHABLE_KEY || !env.CLERK_FRONTEND_API) return html``;
  const { clerkJs, clerkUi } = clerkScriptUrls(env.CLERK_FRONTEND_API);
  return html`<script async crossorigin="anonymous" data-clerk-publishable-key="${env.CLERK_PUBLISHABLE_KEY}" src="${clerkJs}"></script>
<script async crossorigin="anonymous" src="${clerkUi}"></script>`;
}

export function page(
  env: Bindings,
  opts: { title: string; description?: string; path: string; body: Html; app?: boolean; clerk?: boolean },
): Html {
  const title = opts.title === "ADABAYA" ? "ADABAYA — Berilmu. Beradab. Berdaya." : `${opts.title} · ADABAYA`;
  const desc = opts.description ?? "ADABAYA adalah Digital Pesantren nonformal untuk menumbuhkan ilmu, adab, amal, dan daya.";
  const origin = (env.APP_ORIGIN ?? "https://adabaya.biz.id").replace(/\/$/, "");
  const useClerk = opts.app || opts.clerk;
  return html`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#123c32">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${origin}${opts.path}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="website">
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/static/styles.css?v=${ASSET_VERSION}">
${opts.app ? html`<meta name="robots" content="noindex">` : ""}
</head>
<body class="${opts.app ? "is-app" : "is-public"}" data-consent-version="${env.CONSENT_VERSION ?? "2026-12"}" data-clerk-js-major="${String(CLERK_JS_MAJOR)}">
<a class="skip-link" href="#main">Langsung ke konten</a>
${opts.app ? "" : publicHeader(opts.path)}
${opts.body}
${opts.app ? "" : publicFooter()}
${useClerk ? clerkScript(env) : ""}
${useClerk ? html`<script type="module" src="/static/app.js?v=${ASSET_VERSION}"></script>` : html`<script type="module" src="/static/site.js?v=${ASSET_VERSION}"></script>`}
</body>
</html>`;
}

function publicHeader(path: string): Html {
  return html`<header class="site-header" id="site-header">
  <div class="wrap nav">
    <a class="brand" href="/" aria-label="ADABAYA beranda"><span class="mark" aria-hidden="true">A</span><span class="brand-text"><b>ADABAYA</b><small>Digital Pesantren</small></span></a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="primary-nav" data-nav-toggle>Menu</button>
    <nav id="primary-nav" class="primary-nav" aria-label="Navigasi utama">
      ${NAV.map(([href, label]) => html`<a href="${href}" ${path.startsWith(href) ? raw('aria-current="page"') : ""}>${label}</a>`)}
      <a class="nav-cta" href="/app">Masuk / Daftar</a>
    </nav>
  </div>
</header>`;
}

function publicFooter(): Html {
  return html`<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <a class="brand" href="/"><span class="mark" aria-hidden="true">A</span><span class="brand-text"><b>ADABAYA</b><small>Digital Pesantren</small></span></a>
      <p class="footer-tag">Berilmu. Beradab. Berdaya.</p>
      <p class="muted small">Program pembelajaran digital nonformal di bawah MELLERBY. Bukan lembaga pesantren formal dan tidak mengklaim akreditasi.</p>
    </div>
    <nav aria-label="Tautan lembaga"><h2>Lembaga</h2><a href="/tentang">Tentang</a><a href="/visi-misi">Visi &amp; Misi</a><a href="/pilar">Empat Pilar</a><a href="/cara-kerja">Cara Kerja</a></nav>
    <nav aria-label="Tautan belajar"><h2>Belajar</h2><a href="/program">Program</a><a href="/app">Ruang Belajar</a><a href="/faq">FAQ</a><a href="/kontak">Kontak</a></nav>
    <nav aria-label="Tautan legal"><h2>Legal</h2><a href="/privasi">Kebijakan Privasi</a><a href="/ketentuan">Syarat &amp; Ketentuan</a></nav>
  </div>
  <div class="wrap footer-base"><span>© ${new Date().getUTCFullYear()} ADABAYA · MELLERBY</span><span>adabaya.biz.id</span></div>
</footer>`;
}

export function pageHero(kicker: string, title: string, lead: string): Html {
  return html`<section class="page-hero"><div class="wrap"><span class="eyebrow">${kicker}</span><h1>${title}</h1><p class="lead">${lead}</p></div></section>`;
}
