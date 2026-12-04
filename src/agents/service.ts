import type { ModelProvider } from "../ai/provider";
import type { AppUser } from "../auth/rbac";
import { can } from "../auth/rbac";
import type { Bindings } from "../env";
import { logEvent, notify } from "../db/repo";
import { HttpError, newId } from "../lib/http";
import type { AgentOutput, RunOutcome } from "./graph";
import { buildAgentGraph } from "./graph";
import type { AgentId } from "./registry";
import { AGENTS } from "./registry";
import type { Source, ToolDeps } from "./tools";

export type AgentRunResult = {
  taskId: string;
  agent: AgentId;
  status: RunOutcome;
  output: AgentOutput | null;
  sources: Source[];
  model: string | null;
  approvalId: string | null;
  materialId: string | null;
};

export async function runAgent(
  env: Bindings,
  user: AppUser,
  agentId: AgentId,
  input: { message: string; lessonId?: string | null },
  deps: { provider: ModelProvider; tools: ToolDeps },
): Promise<AgentRunResult> {
  const agent = AGENTS[agentId];
  if (!can(user, agent.permission)) throw new HttpError(403, "forbidden", "Anda tidak berwenang menggunakan agen ini.");

  const taskId = newId("tsk");
  // Store only a bounded copy of the request. Learner chat content is visible to the learner and admins only.
  await env.DB.prepare("INSERT INTO agent_tasks (id, agent, requested_by, status, input) VALUES (?, ?, ?, 'running', ?)")
    .bind(taskId, agentId, user.id, JSON.stringify({ message: input.message.slice(0, 2000), lessonId: input.lessonId ?? null }))
    .run();

  const graph = buildAgentGraph(agent, { ...deps, env, user });
  let state;
  try {
    state = await graph.invoke({
      message: input.message,
      lessonId: input.lessonId ?? null,
      sensitivity: null,
      context: [],
      sources: [],
      output: null,
      model: null,
      latencyMs: null,
      outcome: "failed",
      error: null,
    });
  } catch (err) {
    const code = err instanceof HttpError ? err.code : "agent_failed";
    await env.DB.prepare("UPDATE agent_tasks SET status='failed', error=?, updated_at=datetime('now') WHERE id=?").bind(code, taskId).run();
    await logEvent(env.DB, { actorId: user.id, type: "agent.failed", entity: "agent_task", entityId: taskId, detail: { agent: agentId, code } });
    throw err;
  }

  let approvalId: string | null = null;
  let materialId: string | null = null;
  const out = state.output;

  if (state.outcome === "escalated") {
    approvalId = newId("apv");
    await env.DB.prepare(
      `INSERT INTO approvals (id, kind, ref_id, title, payload, required_permission, requested_by)
       VALUES (?, 'escalation', ?, ?, ?, 'escalation:handle', ?)`,
    )
      .bind(
        approvalId,
        taskId,
        state.sensitivity?.category === "safeguarding" ? "Eskalasi keselamatan peserta" : "Pertanyaan keagamaan untuk pendidik",
        JSON.stringify({ category: state.sensitivity?.category ?? "needs_human", question: input.message.slice(0, 2000) }),
        user.id,
      )
      .run();
  } else if (state.outcome === "awaiting_approval" && out?.kind === "content") {
    if (!input.lessonId) {
      await env.DB.prepare("UPDATE agent_tasks SET status='failed', error='lesson_required', updated_at=datetime('now') WHERE id=?").bind(taskId).run();
      throw new HttpError(422, "lesson_required", "Pilih pelajaran tujuan untuk draf materi.");
    }
    materialId = newId("mat");
    const body = `${out.body}${out.reflection_questions.length ? "\n\nPertanyaan refleksi:\n" + out.reflection_questions.map((q) => `- ${q}`).join("\n") : ""}`;
    await env.DB.prepare(
      `INSERT INTO materials (id, lesson_id, kind, title, body, status, ai_generated, requires_scholar_review, author_id)
       VALUES (?, ?, 'text', ?, ?, 'in_review', 1, 1, ?)`,
    )
      .bind(materialId, input.lessonId, out.title, body, user.id)
      .run();
    approvalId = newId("apv");
    await env.DB.prepare(
      `INSERT INTO approvals (id, kind, ref_id, title, payload, required_permission, requested_by)
       VALUES (?, 'material', ?, ?, ?, 'content:review', ?)`,
    )
      .bind(approvalId, materialId, `Tinjau draf materi AI: ${out.title}`, JSON.stringify({ keywords: out.keywords, taskId }), user.id)
      .run();
  } else if (state.outcome === "awaiting_approval" && agent.policy.kind === "approval") {
    approvalId = newId("apv");
    await env.DB.prepare(
      `INSERT INTO approvals (id, kind, ref_id, title, payload, required_permission, requested_by)
       VALUES (?, 'agent_output', ?, ?, ?, ?, ?)`,
    )
      .bind(approvalId, taskId, `Draf ${agent.name}: ${input.message.slice(0, 80)}`, JSON.stringify(out), agent.policy.permission, user.id)
      .run();
  }

  await env.DB.prepare(
    "UPDATE agent_tasks SET status=?, output=?, sources=?, model=?, latency_ms=?, updated_at=datetime('now') WHERE id=?",
  )
    .bind(state.outcome, out ? JSON.stringify(out) : null, JSON.stringify(state.sources), state.model, state.latencyMs, taskId)
    .run();
  await logEvent(env.DB, {
    actorId: user.id,
    type: `agent.${state.outcome}`,
    entity: "agent_task",
    entityId: taskId,
    detail: { agent: agentId, model: state.model, approvalId, materialId },
  });
  if (state.outcome === "escalated") {
    await notify(env.DB, user.id, {
      title: "Pertanyaan Anda diteruskan ke pendidik",
      body: "Pendamping manusia ADABAYA akan meninjau pertanyaan Anda.",
      link: "/app/learn",
    });
  }

  return { taskId, agent: agentId, status: state.outcome, output: out, sources: state.sources, model: state.model, approvalId, materialId };
}
