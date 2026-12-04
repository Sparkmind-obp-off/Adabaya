import { Hono, type Context } from "hono";
import { html } from "hono/html";
import { WorkersAIProvider } from "./ai/provider";
import { clerkIdentityService } from "./auth/clerk";
import { tavilySearch } from "./agents/tools";
import type { AppEnv } from "./env";
import { errorJson, HttpError } from "./lib/http";
import { applySecurityHeaders } from "./lib/security";
import { page } from "./pages/layout";
import { publicRoutes } from "./pages/public";
import { apiRoutes, type ApiDeps } from "./routes/api";

export const defaultDeps: ApiDeps = {
  identity: clerkIdentityService,
  provider: (env) => new WorkersAIProvider(env),
  search: tavilySearch,
};

const PUBLIC_PATHS = ["/", "/tentang", "/visi-misi", "/pilar", "/program", "/cara-kerja", "/faq", "/kontak", "/privasi", "/ketentuan"];

export function createApp(deps: ApiDeps = defaultDeps) {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    const path = c.req.path;
    const method = c.req.method;
    const isApi = path.startsWith("/api/");
    const allowedPost = path === "/kontak";
    if (!isApi && method !== "GET" && method !== "HEAD" && !(method === "POST" && allowedPost)) {
      c.res = new Response("Method not allowed", { status: 405, headers: { allow: allowedPost ? "GET, HEAD, POST" : "GET, HEAD" } });
    } else {
      await next();
    }
    applySecurityHeaders(c.res.headers, c.env);
    if (!c.res.headers.has("cache-control")) {
      c.res.headers.set("cache-control", isApi || path.startsWith("/app") ? "no-store" : "public, max-age=120");
    }
  });

  app.route("/api", apiRoutes(deps));
  app.route("/", publicRoutes());

  // Authenticated application shell (rendered client-side; all data comes from authorized APIs).
  const shell = (c: Context<AppEnv>) =>
    c.html(
      page(c.env, {
        title: "Ruang Belajar",
        path: c.req.path,
        app: true,
        body: html`<div id="app" class="app-root" aria-live="polite"><div class="boot"><span class="mark">A</span><p>Memuat ruang belajar…</p></div></div>
<noscript><p class="wrap">Ruang belajar ADABAYA memerlukan JavaScript.</p></noscript>`,
      }),
    );
  app.get("/app", shell);
  app.get("/app/*", shell);

  app.get("/robots.txt", (c) =>
    c.text(`User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api\nSitemap: ${(c.env.APP_ORIGIN ?? "https://adabaya.biz.id").replace(/\/$/, "")}/sitemap.xml\n`),
  );
  app.get("/sitemap.xml", (c) => {
    const origin = (c.env.APP_ORIGIN ?? "https://adabaya.biz.id").replace(/\/$/, "");
    const urls = PUBLIC_PATHS.map((p) => `<url><loc>${origin}${p}</loc></url>`).join("");
    return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, 200, {
      "content-type": "application/xml; charset=utf-8",
    });
  });

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) return c.json({ error: { code: "not_found", message: "Endpoint tidak ditemukan." } }, 404);
    return c.html(
      page(c.env, {
        title: "Halaman tidak ditemukan",
        path: c.req.path,
        body: html`<main id="main"><section class="page-hero"><div class="wrap"><span class="eyebrow">404</span><h1>Halaman tidak ditemukan.</h1><p class="lead">Halaman yang Anda cari tidak tersedia.</p><p><a class="button primary" href="/">Kembali ke beranda</a></p></div></section></main>`,
      }),
      404,
    );
  });

  app.onError((err, c) => {
    if (c.req.path.startsWith("/api/")) return errorJson(c, err);
    console.error("page_error", err instanceof Error ? err.message : "unknown");
    const status = err instanceof HttpError ? err.status : 500;
    return c.html(
      page(c.env, {
        title: "Terjadi kesalahan",
        path: c.req.path,
        body: html`<main id="main"><section class="page-hero"><div class="wrap"><span class="eyebrow">Kesalahan</span><h1>Maaf, terjadi kesalahan.</h1><p class="lead">Silakan coba lagi beberapa saat lagi.</p><p><a class="button primary" href="/">Kembali ke beranda</a></p></div></section></main>`,
      }),
      status,
    );
  });

  return app;
}
