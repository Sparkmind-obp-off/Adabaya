import { describe, expect, it } from "vitest";
import { setup } from "./helpers/setup";

describe("public website", () => {
  const pages: Array<[string, string]> = [
    ["/", "Menumbuhkan ilmu."],
    ["/tentang", "nonformal"],
    ["/visi-misi", "Visi"],
    ["/pilar", "Adab, Ilmu, Amal, Daya."],
    ["/program", "Adab Penuntut Ilmu"],
    ["/program/adab-penuntut-ilmu", "Mengapa niat didahulukan"],
    ["/cara-kerja", "Bagaimana ADABAYA bekerja"],
    ["/faq", "Apakah ADABAYA pesantren formal?"],
    ["/kontak", "Hubungi ADABAYA"],
    ["/privasi", "Kebijakan Privasi"],
    ["/ketentuan", "Syarat &amp; Ketentuan"],
  ];

  it.each(pages)("GET %s renders with identity and content", async (path, text) => {
    const { request } = setup();
    const res = await request(path);
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(body).toContain(text);
    expect(body).toContain("Berilmu. Beradab. Berdaya.");
  });

  it("never claims formal or accredited status", async () => {
    const { request } = setup();
    const body = await (await request("/tentang")).text();
    expect(body).toContain("tidak mengklaim sebagai pesantren formal");
  });

  it("serves the app shell with noindex and no-store", async () => {
    const { request } = setup();
    const res = await request("/app/learn");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toContain('name="robots" content="noindex"');
  });

  it("returns 404 page for unknown routes and unpublished programs", async () => {
    const { request } = setup();
    expect((await request("/tidak-ada")).status).toBe(404);
    expect((await request("/program/tidak-ada")).status).toBe(404);
  });

  it("rejects unsupported methods on pages", async () => {
    const { request } = setup();
    const res = await request("/", { method: "POST" });
    expect(res.status).toBe(405);
  });

  it("exposes public API: health, pillars, programs", async () => {
    const { request } = setup();
    expect(await (await request("/api/health")).json()).toEqual({ status: "ok", service: "adabaya" });
    const pillars = (await (await request("/api/pillars")).json()) as Array<{ id: string }>;
    expect(pillars.map((p) => p.id)).toEqual(["adab", "ilmu", "amal", "daya"]);
    const programs = (await (await request("/api/programs")).json()) as Array<{ slug: string; lessons: number }>;
    expect(programs).toHaveLength(3);
    expect(programs.every((p) => p.lessons === 4)).toBe(true);
  });

  it("publishes robots.txt and sitemap.xml", async () => {
    const { request } = setup();
    expect(await (await request("/robots.txt")).text()).toContain("Disallow: /app");
    expect(await (await request("/sitemap.xml")).text()).toContain("https://adabaya.biz.id/privasi");
  });
});

describe("security headers", () => {
  it("sets CSP, frame, sniffing and referrer protections on pages and API", async () => {
    const { request } = setup();
    for (const path of ["/", "/api/health", "/app"]) {
      const res = await request(path);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      const csp = res.headers.get("content-security-policy")!;
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).not.toContain("'unsafe-eval'");
      expect(csp).toMatch(/script-src 'self' https:\/\/clerk\.test\.adabaya\.biz\.id/);
    }
  });

  it("adds HSTS only in production", async () => {
    const prod = setup({ env: { APP_ENV: "production" } });
    expect((await prod.request("/")).headers.get("strict-transport-security")).toContain("max-age=");
    const test = setup();
    expect((await test.request("/")).headers.get("strict-transport-security")).toBeNull();
  });

  it("does not render inline scripts (CSP-compatible)", async () => {
    const { request } = setup();
    const body = await (await request("/")).text();
    expect(body).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });
});

describe("contact form", () => {
  const form = (fields: Record<string, string>) => {
    const fd = new URLSearchParams(fields);
    return { method: "POST", body: fd.toString(), headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": "203.0.113.9" } };
  };

  it("stores a valid message and redirects with success", async () => {
    const { request, raw } = setup();
    const res = await request("/kontak", form({ name: "Aisyah", email: "AISYAH@example.com", topic: "program", message: "Assalamualaikum, kapan program dibuka?" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/kontak?status=ok");
    const row = raw.prepare("SELECT email, topic FROM contact_messages").get() as { email: string; topic: string };
    expect(row).toEqual({ email: "aisyah@example.com", topic: "program" });
  });

  it("rejects invalid input without storing it", async () => {
    const { request, raw } = setup();
    const res = await request("/kontak", form({ name: "A", email: "bukan-email", message: "pendek" }));
    expect(res.headers.get("location")).toBe("/kontak?status=invalid");
    expect((raw.prepare("SELECT COUNT(*) AS n FROM contact_messages").get() as { n: number }).n).toBe(0);
  });

  it("silently drops honeypot submissions", async () => {
    const { request, raw } = setup();
    await request("/kontak", form({ name: "Bot", email: "bot@example.com", message: "spam spam spam spam", website: "http://spam" }));
    expect((raw.prepare("SELECT COUNT(*) AS n FROM contact_messages").get() as { n: number }).n).toBe(0);
  });

  it("rate limits per network per day", async () => {
    const { request } = setup();
    const ok = { name: "Fulan", email: "f@example.com", message: "Pesan uji yang cukup panjang." };
    for (let i = 0; i < 5; i++) expect((await request("/kontak", form(ok))).headers.get("location")).toBe("/kontak?status=ok");
    expect((await request("/kontak", form(ok))).headers.get("location")).toBe("/kontak?status=limited");
  });
});
