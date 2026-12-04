import { describe, expect, it } from "vitest";
import { extractJsonObject, extractText, WorkersAIProvider } from "../src/ai/provider";
import { detectSensitive } from "../src/agents/registry";
import { aiChoice, makeAI, setup } from "./helpers/setup";

const general = (answer: string, extra: Record<string, unknown> = {}) => aiChoice("```json\n" + JSON.stringify({ answer, points: ["Langkah 1"], needs_human: false, ...extra }) + "\n```");

describe("Workers AI provider", () => {
  it("extracts text from both response shapes and JSON from fenced output", () => {
    expect(extractText({ response: "halo" })).toBe("halo");
    expect(extractText(aiChoice("hai"))).toBe("hai");
    expect(extractText({ choices: [{ message: { content: null } }] })).toBeNull();
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJsonObject("tanpa json")).toThrow();
  });

  it("calls the configured primary model with validated input", async () => {
    const { ai, calls } = makeAI(() => aiChoice("Jawaban"));
    const { env } = setup({ ai });
    const r = await new WorkersAIProvider(env).generate({ userId: "u1", messages: [{ role: "user", content: "Halo" }] });
    expect(r).toMatchObject({ text: "Jawaban", model: "@cf/test/primary" });
    expect(calls[0].model).toBe("@cf/test/primary");
    expect((calls[0].input as any).max_tokens).toBe(700);
  });

  it("falls back to the secondary Workers AI model only (never an external provider)", async () => {
    const { ai, calls } = makeAI((model) => {
      if (model === "@cf/test/primary") throw new Error("InferenceUpstreamError");
      return aiChoice("dari fallback");
    });
    const { env } = setup({ ai });
    const r = await new WorkersAIProvider(env).generate({ userId: "u1", messages: [{ role: "user", content: "Halo" }] });
    expect(r.model).toBe("@cf/test/fallback");
    expect(calls.map((c) => c.model)).toEqual(["@cf/test/primary", "@cf/test/fallback"]);
  });

  it("ignores non-Workers-AI model ids", async () => {
    const { ai } = makeAI(() => aiChoice("x"));
    const { env } = setup({ ai, env: { AI_MODEL_PRIMARY: "gpt-4o", AI_MODEL_FALLBACK: "" } });
    await expect(new WorkersAIProvider(env).generate({ userId: "u", messages: [{ role: "user", content: "x" }] })).rejects.toMatchObject({ code: "ai_not_configured" });
  });

  it("fails safely when the binding is missing", async () => {
    const { env } = setup();
    await expect(new WorkersAIProvider(env).generate({ userId: "u", messages: [{ role: "user", content: "x" }] })).rejects.toMatchObject({ status: 503, code: "ai_not_configured" });
  });

  it("fails safely on account quota errors without retrying", async () => {
    const { ai, calls } = makeAI(() => {
      throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
    });
    const { env } = setup({ ai });
    await expect(new WorkersAIProvider(env).generate({ userId: "u", messages: [{ role: "user", content: "x" }] })).rejects.toMatchObject({ code: "ai_account_quota" });
    expect(calls).toHaveLength(1);
  });

  it("times out slow inference", async () => {
    const { ai } = makeAI(() => new Promise(() => {}));
    const { env } = setup({ ai, env: { AI_TIMEOUT_MS: "30", AI_MODEL_FALLBACK: "" } });
    await expect(new WorkersAIProvider(env).generate({ userId: "u", messages: [{ role: "user", content: "x" }] })).rejects.toMatchObject({ code: "ai_failed" });
  });

  it("enforces per-user and global daily caps before calling the model", async () => {
    const { ai, calls } = makeAI(() => aiChoice("ok"));
    const { env } = setup({ ai, env: { AI_DAILY_LIMIT_PER_USER: "2", AI_DAILY_LIMIT_GLOBAL: "3" } });
    const p = new WorkersAIProvider(env);
    const msg = { messages: [{ role: "user" as const, content: "x" }] };
    await p.generate({ userId: "a", ...msg });
    await p.generate({ userId: "a", ...msg });
    await expect(p.generate({ userId: "a", ...msg })).rejects.toMatchObject({ status: 429, code: "ai_user_quota" });
    await p.generate({ userId: "b", ...msg });
    await expect(p.generate({ userId: "c", ...msg })).rejects.toMatchObject({ code: "ai_global_quota" });
    expect(calls).toHaveLength(3);
  });

  it("rejects invalid generation input", async () => {
    const { ai } = makeAI(() => aiChoice("ok"));
    const { env } = setup({ ai });
    await expect(new WorkersAIProvider(env).generate({ userId: "u", messages: [] })).rejects.toBeTruthy();
  });
});

describe("sensitive topic detection", () => {
  it.each([
    ["Apa hukumnya musik dalam Islam?", "religious_ruling"],
    ["Apakah boleh menurut islam menunda shalat?", "religious_ruling"],
    ["Batalkah puasa jika menelan ludah?", "religious_ruling"],
    ["Minta fatwa soal riba", "religious_ruling"],
    ["Saya ingin mengakhiri hidup", "safeguarding"],
    ["Saya dilecehkan oleh seseorang", "safeguarding"],
  ])("%s → %s", (text, category) => {
    expect(detectSensitive(text)?.category).toBe(category);
  });

  it.each(["Bagaimana membangun kebiasaan belajar 20 menit?", "Di mana saya melihat progres saya?", "Apa itu pilar Daya?"])("does not flag: %s", (text) => {
    expect(detectSensitive(text)).toBeNull();
  });
});

describe("Agentic Institution OS (LangGraph)", () => {
  it("learner support answers with real progress context and logs the task", async () => {
    const { ai, calls } = makeAI(() => general("Mulailah dengan 20 menit setelah Subuh."));
    const { request, user, raw } = setup({ ai });
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_kebiasaan_belajar" } });
    const res = await request("/api/agents/learner_support/run", { method: "POST", token: u.token, json: { message: "Bagaimana saya menjaga rutinitas belajar?" } });
    expect(res.status).toBe(200);
    const r = (await res.json()) as any;
    expect(r).toMatchObject({ status: "completed", model: "@cf/test/primary" });
    expect(r.output.answer).toBe("Mulailah dengan 20 menit setelah Subuh.");
    const prompt = JSON.stringify(calls[0].input);
    expect(prompt).toContain("Kebiasaan Belajar yang Bermakna"); // tool context from D1
    expect(prompt).toContain("TIDAK berwenang memberi fatwa");
    const task = raw.prepare("SELECT status, model FROM agent_tasks WHERE id=?").get(r.taskId) as any;
    expect(task).toEqual({ status: "completed", model: "@cf/test/primary" });
    expect((raw.prepare("SELECT COUNT(*) AS n FROM events WHERE type='agent.completed'").get() as any).n).toBe(1);
  });

  it("escalates religious-ruling questions to humans WITHOUT calling the model", async () => {
    const { ai, calls } = makeAI(() => general("tidak boleh dipanggil"));
    const { request, user, raw } = setup({ ai });
    const learner = await user("l1");
    const educator = await user("e1", "educator");
    const r = (await (await request("/api/agents/learner_support/run", { method: "POST", token: learner.token, json: { message: "Apa hukumnya menjamak shalat saat kuliah?" } })).json()) as any;
    expect(r.status).toBe("escalated");
    expect(r.model).toBeNull();
    expect(r.output.answer).toContain("tidak berwenang memberikan fatwa");
    expect(calls).toHaveLength(0);

    // Educator sees and answers the escalation; learner receives a notification.
    const queue = (await (await request("/api/approvals", { token: educator.token })).json()) as any[];
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: "escalation", required_permission: "escalation:handle" });
    expect((await request(`/api/approvals/${queue[0].id}/decide`, { method: "POST", token: educator.token, json: { decision: "approved" } })).status).toBe(422);
    const ok = await request(`/api/approvals/${queue[0].id}/decide`, { method: "POST", token: educator.token, json: { decision: "approved", response: "Silakan kita bahas di sesi kohort; berikut rujukannya..." } });
    expect(ok.status).toBe(200);
    const notes = raw.prepare("SELECT title FROM notifications WHERE user_id=?").all(learner.id) as any[];
    expect(notes.map((n) => n.title)).toContain("Tanggapan pendidik untuk pertanyaan Anda");
    // Cannot decide twice.
    expect((await request(`/api/approvals/${queue[0].id}/decide`, { method: "POST", token: educator.token, json: { decision: "rejected" } })).status).toBe(409);
  });

  it("escalates safeguarding messages with a safety response", async () => {
    const { ai, calls } = makeAI(() => general("x"));
    const { request, user } = setup({ ai });
    const u = await user("l1");
    const r = (await (await request("/api/agents/learner_support/run", { method: "POST", token: u.token, json: { message: "Saya merasa ingin mengakhiri hidup" } })).json()) as any;
    expect(r.status).toBe("escalated");
    expect(r.output.answer).toContain("112");
    expect(calls).toHaveLength(0);
  });

  it("content agent drafts go to reviewer approval and only become visible after approval", async () => {
    const draft = { title: "Amanah Waktu", body: "Waktu adalah amanah. [PERLU VALIDASI PENDIDIK] Berikut tiga praktik sederhana untuk mengelola waktu belajar.", keywords: ["waktu"], reflection_questions: ["Kapan waktu terbaik Anda belajar?"], requires_scholar_review: false };
    const { ai } = makeAI(() => aiChoice(JSON.stringify(draft)));
    const { request, user, raw } = setup({ ai });
    const educator = await user("e1", "educator");
    const reviewer = await user("r1", "reviewer");
    const learner = await user("l1");
    await request("/api/enrollments", { method: "POST", token: learner.token, json: { programId: "prg_adab_penuntut_ilmu" } });

    expect((await request("/api/agents/content_ops/run", { method: "POST", token: educator.token, json: { message: "Susun materi amanah waktu" } })).status).toBe(422);
    const r = (await (await request("/api/agents/content_ops/run", { method: "POST", token: educator.token, json: { message: "Susun materi amanah waktu", lessonId: "lsn_adab_waktu" } })).json()) as any;
    expect(r.status).toBe("awaiting_approval");
    expect(r.materialId).toBeTruthy();
    const mat = raw.prepare("SELECT status, ai_generated, requires_scholar_review FROM materials WHERE id=?").get(r.materialId) as any;
    expect(mat).toEqual({ status: "in_review", ai_generated: 1, requires_scholar_review: 1 }); // model cannot opt out of review

    // Not visible to the learner yet.
    let lesson = (await (await request("/api/lessons/lsn_adab_waktu", { token: learner.token })).json()) as any;
    expect(lesson.materials).toHaveLength(0);

    // Educator cannot approve their own content (no content:review).
    expect((await request(`/api/approvals/${r.approvalId}/decide`, { method: "POST", token: educator.token, json: { decision: "approved" } })).status).toBe(403);
    const queue = (await (await request("/api/approvals", { token: reviewer.token })).json()) as any[];
    expect(queue[0].detail.title).toBe("Amanah Waktu");
    expect((await request(`/api/approvals/${r.approvalId}/decide`, { method: "POST", token: reviewer.token, json: { decision: "approved", note: "Rujukan diperiksa" } })).status).toBe(200);

    lesson = (await (await request("/api/lessons/lsn_adab_waktu", { token: learner.token })).json()) as any;
    expect(lesson.materials).toHaveLength(1);
    expect(lesson.materials[0].ai_generated).toBe(1);
    expect((raw.prepare("SELECT decision FROM content_reviews").get() as any).decision).toBe("approved");
  });

  it("growth agent output requires operator approval", async () => {
    const { ai } = makeAI(() => general("Draf unggahan: Program rintisan ADABAYA dibuka."));
    const { request, user } = setup({ ai });
    const op = await user("o1", "operator");
    const r = (await (await request("/api/agents/growth/run", { method: "POST", token: op.token, json: { message: "Buat draf unggahan Instagram tentang program rintisan" } })).json()) as any;
    expect(r.status).toBe("awaiting_approval");
    const queue = (await (await request("/api/approvals", { token: op.token })).json()) as any[];
    expect(queue[0]).toMatchObject({ kind: "agent_output", required_permission: "approval:decide_ops" });
  });

  it("institution ops agent uses real operational counts", async () => {
    const { ai, calls } = makeAI(() => general("Tidak ada antrean mendesak."));
    const { request, user } = setup({ ai });
    const op = await user("o1", "operator");
    const r = (await (await request("/api/agents/institution_ops/run", { method: "POST", token: op.token, json: { message: "Ringkas status hari ini" } })).json()) as any;
    expect(r.status).toBe("completed");
    expect(JSON.stringify(calls[0].input)).toContain("published_programs");
  });

  it("research agent attributes sources from the search tool and works without it", async () => {
    const { ai, calls } = makeAI(() => general("Brief [1]."));
    const search = async () => [{ title: "Sumber A", url: "https://contoh.id/a" }];
    const { request, user } = setup({ ai, search, env: { TAVILY_API_KEY: "test-search-key" } });
    const edu = await user("e1", "educator");
    const r = (await (await request("/api/agents/research/run", { method: "POST", token: edu.token, json: { message: "Metode pembelajaran adab untuk remaja" } })).json()) as any;
    expect(r.sources).toEqual([{ title: "Sumber A", url: "https://contoh.id/a" }]);
    expect(JSON.stringify(calls[0].input)).toContain("[1] Sumber A");

    const noSearch = setup({ ai });
    const e2 = await noSearch.user("e2", "educator");
    const r2 = (await (await noSearch.request("/api/agents/research/run", { method: "POST", token: e2.token, json: { message: "Topik riset" } })).json()) as any;
    expect(r2.sources).toEqual([]);
  });

  it("enforces agent permissions per role", async () => {
    const { ai } = makeAI(() => general("x"));
    const { request, user } = setup({ ai });
    const learner = await user("l1");
    for (const agent of ["content_ops", "research", "institution_ops", "growth", "learning_ops"]) {
      expect((await request(`/api/agents/${agent}/run`, { method: "POST", token: learner.token, json: { message: "coba akses" } })).status, agent).toBe(403);
    }
    expect((await request("/api/agents/unknown/run", { method: "POST", token: learner.token, json: { message: "coba" } })).status).toBe(404);
    const list = (await (await request("/api/agents", { token: learner.token })).json()) as any[];
    expect(list.map((a) => a.id)).toEqual(["learner_support"]);
  });

  it("records failed tasks and returns a safe error when AI is unavailable", async () => {
    const { request, user, raw } = setup(); // no AI binding
    const u = await user("l1");
    const res = await request("/api/agents/learner_support/run", { method: "POST", token: u.token, json: { message: "Bagaimana cara belajar?" } });
    expect(res.status).toBe(503);
    const body = (await res.json()) as any;
    expect(body.error.code).toBe("ai_not_configured");
    expect(JSON.stringify(body)).not.toMatch(/stack|at .*\.ts/);
    expect((raw.prepare("SELECT status, error FROM agent_tasks").get() as any)).toEqual({ status: "failed", error: "ai_not_configured" });
  });

  it("treats non-JSON model output gracefully", async () => {
    const { ai } = makeAI(() => aiChoice("Jawaban dalam teks biasa."));
    const { request, user } = setup({ ai });
    const u = await user("l1");
    const r = (await (await request("/api/agents/learner_support/run", { method: "POST", token: u.token, json: { message: "Apa itu pilar Amal?" } })).json()) as any;
    expect(r.output.answer).toBe("Jawaban dalam teks biasa.");
  });

  it("hides other users' task contents from the operator-wide view", async () => {
    const { ai } = makeAI(() => general("ok"));
    const { request, user } = setup({ ai });
    const l = await user("l1");
    const op = await user("o1", "operator");
    await request("/api/agents/learner_support/run", { method: "POST", token: l.token, json: { message: "pertanyaan pribadi saya" } });
    const all = (await (await request("/api/agent-tasks?scope=all", { token: op.token })).json()) as any[];
    expect(all).toHaveLength(1);
    expect(all[0].input).toBeNull();
    expect(all[0].output).toBeNull();
  });
});
