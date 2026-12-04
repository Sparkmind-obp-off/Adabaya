import type { AppUser } from "../auth/rbac";
import { can } from "../auth/rbac";
import type { Bindings } from "../env";
import { consumeQuota } from "../db/repo";

/**
 * Agent tools are server-side, read-scoped functions. Each tool checks the *requesting user's*
 * permission again, so an agent can never read more than its caller is allowed to.
 */
export type ToolContext = { env: Bindings; user: AppUser; input: Record<string, unknown> };
export type ToolResult = { name: string; summary: string; data: unknown; sources?: Source[] };
export type Source = { title: string; url: string };

export type SearchClient = (query: string, env: Bindings) => Promise<Source[] & { snippets?: string[] }>;

export type ToolName = "my_progress" | "catalog" | "cohort_progress" | "ops_snapshot" | "lesson_context" | "web_search";

export type AgentTool = { name: ToolName; run(ctx: ToolContext, deps: ToolDeps): Promise<ToolResult> };
export type ToolDeps = { search?: SearchClient };

const myProgress: AgentTool = {
  name: "my_progress",
  async run({ env, user }) {
    const rows = await env.DB.prepare(
      `SELECT p.title AS program, l.title AS lesson, l.pillar, pr.status, pr.updated_at
       FROM progress pr JOIN lessons l ON l.id = pr.lesson_id JOIN programs p ON p.id = l.program_id
       WHERE pr.user_id = ? ORDER BY pr.updated_at DESC LIMIT 15`,
    )
      .bind(user.id)
      .all();
    const enrolled = await env.DB.prepare(
      `SELECT p.title, (SELECT COUNT(*) FROM lessons l WHERE l.program_id = p.id AND l.status='published') AS total,
         (SELECT COUNT(*) FROM progress pr JOIN lessons l ON l.id = pr.lesson_id
            WHERE pr.user_id = e.user_id AND l.program_id = p.id AND pr.status='completed') AS done
       FROM enrollments e JOIN programs p ON p.id = e.program_id WHERE e.user_id = ? AND e.status='active'`,
    )
      .bind(user.id)
      .all();
    return {
      name: "my_progress",
      summary: `Peserta terdaftar di ${enrolled.results.length} program; ${rows.results.length} aktivitas terbaru.`,
      data: { enrolled: enrolled.results, recent: rows.results },
    };
  },
};

const catalog: AgentTool = {
  name: "catalog",
  async run({ env }) {
    const rows = await env.DB.prepare(
      `SELECT p.slug, p.title, p.pillar, p.level, p.summary,
        (SELECT COUNT(*) FROM lessons l WHERE l.program_id = p.id AND l.status='published') AS lessons
       FROM programs p WHERE p.status='published' ORDER BY p.created_at`,
    ).all();
    return { name: "catalog", summary: `${rows.results.length} program terbit.`, data: rows.results };
  },
};

const cohortProgress: AgentTool = {
  name: "cohort_progress",
  async run({ env, user }) {
    if (!can(user, "progress:cohort")) return { name: "cohort_progress", summary: "Tidak berwenang.", data: [] };
    // Educators only see cohorts assigned to them; administrators see all. Aggregates only.
    const scope = user.role === "administrator" ? "1=1" : "c.educator_id = ?";
    const stmt = env.DB.prepare(
      `SELECT c.name AS cohort, p.title AS program, COUNT(DISTINCT e.user_id) AS learners,
         (SELECT COUNT(*) FROM progress pr JOIN enrollments e2 ON e2.user_id = pr.user_id
            JOIN lessons l ON l.id = pr.lesson_id
            WHERE e2.cohort_id = c.id AND l.program_id = c.program_id AND pr.status='completed') AS completed_lessons
       FROM cohorts c JOIN programs p ON p.id = c.program_id LEFT JOIN enrollments e ON e.cohort_id = c.id
       WHERE ${scope} GROUP BY c.id LIMIT 20`,
    );
    const rows = await (user.role === "administrator" ? stmt : stmt.bind(user.id)).all();
    return { name: "cohort_progress", summary: `${rows.results.length} kohort dalam cakupan.`, data: rows.results };
  },
};

const opsSnapshot: AgentTool = {
  name: "ops_snapshot",
  async run({ env, user }) {
    if (!can(user, "ops:read")) return { name: "ops_snapshot", summary: "Tidak berwenang.", data: {} };
    const q = (sql: string) => env.DB.prepare(sql).first<{ n: number }>().then((r) => r?.n ?? 0);
    const data = {
      pending_approvals: await q("SELECT COUNT(*) AS n FROM approvals WHERE status='pending'"),
      materials_in_review: await q("SELECT COUNT(*) AS n FROM materials WHERE status='in_review'"),
      new_contact_messages: await q("SELECT COUNT(*) AS n FROM contact_messages WHERE status='new'"),
      failed_agent_tasks_7d: await q("SELECT COUNT(*) AS n FROM agent_tasks WHERE status='failed' AND created_at >= datetime('now','-7 day')"),
      active_learners: await q("SELECT COUNT(DISTINCT user_id) AS n FROM enrollments WHERE status='active'"),
      published_programs: await q("SELECT COUNT(*) AS n FROM programs WHERE status='published'"),
    };
    return { name: "ops_snapshot", summary: "Ringkasan operasional nyata dari basis data.", data };
  },
};

const lessonContext: AgentTool = {
  name: "lesson_context",
  async run({ env, input }) {
    const lessonId = typeof input.lessonId === "string" ? input.lessonId : null;
    if (!lessonId) return { name: "lesson_context", summary: "Tidak ada pelajaran dipilih.", data: null };
    const row = await env.DB.prepare(
      `SELECT l.id, l.title, l.summary, l.pillar, p.title AS program FROM lessons l JOIN programs p ON p.id = l.program_id WHERE l.id = ?`,
    )
      .bind(lessonId)
      .first();
    return { name: "lesson_context", summary: row ? "Konteks pelajaran dimuat." : "Pelajaran tidak ditemukan.", data: row };
  },
};

const webSearch: AgentTool = {
  name: "web_search",
  async run({ env, input }, deps) {
    const query = typeof input.message === "string" ? input.message.slice(0, 300) : "";
    if (!deps.search || !env.TAVILY_API_KEY) {
      return { name: "web_search", summary: "Pencarian web tidak dikonfigurasi; brief disusun tanpa sumber eksternal.", data: [], sources: [] };
    }
    if (!(await consumeQuota(env.DB, "search:global", 30))) {
      return { name: "web_search", summary: "Kuota pencarian harian habis.", data: [], sources: [] };
    }
    try {
      const sources = await deps.search(query, env);
      return { name: "web_search", summary: `${sources.length} sumber ditemukan.`, data: sources, sources };
    } catch {
      return { name: "web_search", summary: "Pencarian web gagal; brief disusun tanpa sumber eksternal.", data: [], sources: [] };
    }
  },
};

export const TOOLS: Record<ToolName, AgentTool> = {
  my_progress: myProgress,
  catalog,
  cohort_progress: cohortProgress,
  ops_snapshot: opsSnapshot,
  lesson_context: lessonContext,
  web_search: webSearch,
};

/** Tavily search client (user-supplied key; free tier). Snippets are truncated and treated as untrusted data. */
export const tavilySearch: SearchClient = async (query, env) => {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.TAVILY_API_KEY}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: "basic" }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`search_${res.status}`);
  const body = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
  return (body.results ?? [])
    .filter((r) => typeof r.url === "string" && /^https:\/\//.test(r.url))
    .slice(0, 5)
    .map((r) => ({ title: String(r.title ?? r.url).slice(0, 200), url: String(r.url), snippet: String(r.content ?? "").slice(0, 500) }));
};
