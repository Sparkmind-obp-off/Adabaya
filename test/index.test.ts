import { describe, expect, it } from "vitest";
import worker from "../src/index";

describe("ADABAYA public foundation", () => {
  it("serves a public landing page with the approved identity", async () => {
    const response = await worker.fetch(new Request("https://adabaya.biz.id/"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(body).toContain("ADABAYA");
    expect(body).toContain("Berilmu. Beradab. Berdaya.");
    expect(body).toContain("nonformal");
  });

  it("exposes a minimal health endpoint", async () => {
    const response = await worker.fetch(new Request("https://adabaya.biz.id/api/health"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", service: "adabaya" });
  });

  it("returns the four learning pillars as structured data", async () => {
    const response = await worker.fetch(new Request("https://adabaya.biz.id/api/pillars"));
    const data = await response.json() as Array<{ id: string }>;

    expect(response.status).toBe(200);
    expect(data.map((item) => item.id)).toEqual(["adab", "ilmu", "amal", "daya"]);
  });

  it("rejects unsupported methods and unknown routes", async () => {
    const methodResponse = await worker.fetch(new Request("https://adabaya.biz.id/", { method: "POST" }));
    const missingResponse = await worker.fetch(new Request("https://adabaya.biz.id/not-found"));

    expect(methodResponse.status).toBe(405);
    expect(missingResponse.status).toBe(404);
  });

  it("sets baseline browser security headers", async () => {
    const response = await worker.fetch(new Request("https://adabaya.biz.id/"));

    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });
});
