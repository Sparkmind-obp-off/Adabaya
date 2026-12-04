import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import type { ModelProvider } from "../ai/provider";
import type { IdentityService } from "../auth/clerk";
import { requireAuth } from "../auth/clerk";
import type { AppUser, Permission } from "../auth/rbac";
import { can, isRole, permissionsFor, ROLES } from "../auth/rbac";
import { AGENTS, type AgentId } from "../agents/registry";
import { runAgent } from "../agents/service";
import type { SearchClient } from "../agents/tools";
import { logEvent, notify } from "../db/repo";
import type { AppEnv, Bindings } from "../env";
import { HttpError, newId, parseBody, trimmed } from "../lib/http";
import { PILLARS } from "../pages/content";

export type ApiDeps = {
  identity: IdentityService;
  provider: (env: Bindings) => ModelProvider;
  search?: SearchClient;
};

const PILLAR = z.enum(["adab", "ilmu", "amal", "daya", "terpadu"]);
const ID = z.string().trim().min(3).max(64).regex(/^[A-Za-z0-9_-]+$/);

function need(c: Context<AppEnv>, permission: Permission): AppUser {
  const user = c.get("user");
  if (!can(user, permission)) throw new HttpError(403, "forbidden", "Anda tidak memiliki izin untuk tindakan ini.");
  return user;
}

function needConsent(c: Context<AppEnv>): AppUser {
  const user = c.get("user");
  if (!user.consentAt || user.consentVersion !== (c.env.CONSENT_VERSION ?? "2026-12")) {
    throw new HttpError(428, "consent_required", "Mohon setujui kebijakan privasi sebelum melanjutkan.");
  }
  return user;
}

const noStore = async (c: Context<AppEnv>, next: () => Promise<void>) => {
  await next();
  c.header("cache-control", "no-store");
};

export function apiRoutes(deps: ApiDeps) {
  const api = new Hono<AppEnv>();

  // ---------- Public ----------
  api.get("/health", (c) => c.json({ status: "ok", service: "adabaya" }));
  api.get("/pillars", (c) => c.json(PILLARS.map(({ id, title, description }) => ({ id, title, description }))));

  api.get("/programs", async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT p.id, p.slug, p.title, p.summary, p.pillar, p.level,
        (SELECT COUNT(*) FROM lessons l WHERE l.program_id = p.id AND l.status='published') AS lessons
       FROM programs p WHERE p.status='published' ORDER BY p.created_at, p.slug`,
    ).all();
    return c.json(rows.results);
  });

  api.get("/programs/:slug", async (c) => {
    const slug = c.req.param("slug");
    const program = await c.env.DB.prepare("SELECT id, slug, title, summary, pillar, level FROM programs WHERE slug=? AND status='published'")
      .bind(slug)
      .first<{ id: string }>();
    if (!program) throw new HttpError(404, "not_found", "Program tidak ditemukan.");
    const lessons = await c.env.DB.prepare(
      `SELECT l.id, l.title, l.summary, l.pillar, l.duration_min, lp.title AS path_title, lp.id AS path_id
       FROM lessons l JOIN learning_paths lp ON lp.id = l.path_id
       WHERE l.program_id = ? AND l.status='published' ORDER BY lp.position, l.position`,
    )
      .bind(program.id)
      .all();
    return c.json({ ...program, lessons: lessons.results });
  });

  // ---------- Authenticated ----------
  const auth = new Hono<AppEnv>();
  auth.use("*", noStore);
  auth.use("*", requireAuth(deps.identity));

  auth.get("/me", (c) => {
    const user = c.get("user");
    const version = c.env.CONSENT_VERSION ?? "2026-12";
    return c.json({
      user: { id: user.id, displayName: user.displayName, email: user.email, role: user.role },
      permissions: permissionsFor(user.role),
      consent: { required: user.consentVersion !== version || !user.consentAt, version, acceptedAt: user.consentAt },
    });
  });

  auth.post("/me/consent", async (c) => {
    const user = c.get("user");
    const body = await parseBody(c, z.object({ version: z.string().max(20), accept: z.literal(true) }));
    const version = c.env.CONSENT_VERSION ?? "2026-12";
    if (body.version !== version) throw new HttpError(409, "consent_version_mismatch", "Versi kebijakan sudah diperbarui. Muat ulang halaman.");
    await c.env.DB.prepare("UPDATE users SET consent_at = datetime('now'), consent_version = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(version, user.id)
      .run();
    await logEvent(c.env.DB, { actorId: user.id, type: "consent.accepted", entity: "user", entityId: user.id, detail: { version } });
    return c.json({ ok: true });
  });

  auth.get("/me/export", async (c) => {
    const user = c.get("user");
    const q = (sql: string) => c.env.DB.prepare(sql).bind(user.id).all().then((r) => r.results);
    const data = {
      exported_at: new Date().toISOString(),
      profile: await c.env.DB.prepare("SELECT id, email, display_name, role, status, consent_at, consent_version, created_at FROM users WHERE id=?").bind(user.id).first(),
      enrollments: await q("SELECT program_id, cohort_id, status, created_at FROM enrollments WHERE user_id=?"),
      progress: await q("SELECT lesson_id, status, reflection, updated_at FROM progress WHERE user_id=?"),
      notifications: await q("SELECT title, body, created_at, read_at FROM notifications WHERE user_id=?"),
      agent_tasks: await q("SELECT agent, status, input, output, created_at FROM agent_tasks WHERE requested_by=?"),
    };
    await logEvent(c.env.DB, { actorId: user.id, type: "data.exported", entity: "user", entityId: user.id });
    c.header("content-disposition", 'attachment; filename="adabaya-data-saya.json"');
    return c.json(data);
  });

  auth.delete("/me", async (c) => {
    const user = c.get("user");
    await parseBody(c, z.object({ confirm: z.literal("HAPUS") }));
    if (user.role === "administrator") {
      const admins = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='administrator' AND status='active'").first<{ n: number }>();
      if ((admins?.n ?? 0) <= 1) throw new HttpError(409, "last_admin", "Administrator terakhir tidak dapat menghapus akunnya.");
    }
    const db = c.env.DB;
    // Learner-owned personal data is deleted; audit events keep only the pseudonymous id.
    await db.batch([
      db.prepare("DELETE FROM progress WHERE user_id=?").bind(user.id),
      db.prepare("DELETE FROM enrollments WHERE user_id=?").bind(user.id),
      db.prepare("DELETE FROM notifications WHERE user_id=?").bind(user.id),
      db.prepare("UPDATE agent_tasks SET input='{}', output=NULL, sources=NULL WHERE requested_by=?").bind(user.id),
      db.prepare("UPDATE approvals SET payload='{}' WHERE requested_by=? AND kind='escalation'").bind(user.id),
      db.prepare(
        "UPDATE users SET status='deleted', email=NULL, display_name='(dihapus)', clerk_user_id=NULL, deleted_at=datetime('now'), updated_at=datetime('now') WHERE id=?",
      ).bind(user.id),
    ]);
    const identityDeleted = await deps.identity.deleteIdentity(user.clerkUserId, c.env);
    await logEvent(db, { actorId: user.id, type: "user.deleted", entity: "user", entityId: user.id, detail: { identityDeleted } });
    return c.json({ ok: true, identityDeleted });
  });

  auth.get("/dashboard", async (c) => {
    const user = c.get("user");
    const db = c.env.DB;
    const enrollments = await db
      .prepare(
        `SELECT p.id, p.slug, p.title, p.pillar, e.status, e.created_at,
           (SELECT COUNT(*) FROM lessons l WHERE l.program_id = p.id AND l.status='published') AS total,
           (SELECT COUNT(*) FROM progress pr JOIN lessons l ON l.id = pr.lesson_id
              WHERE pr.user_id = e.user_id AND l.program_id = p.id AND pr.status='completed') AS done,
           (SELECT l.id FROM lessons l JOIN learning_paths lp ON lp.id = l.path_id
              WHERE l.program_id = p.id AND l.status='published'
                AND l.id NOT IN (SELECT lesson_id FROM progress WHERE user_id = e.user_id AND status='completed')
              ORDER BY lp.position, l.position LIMIT 1) AS next_lesson_id
         FROM enrollments e JOIN programs p ON p.id = e.program_id
         WHERE e.user_id = ? AND e.status IN ('active','completed') ORDER BY e.created_at`,
      )
      .bind(user.id)
      .all<{ id: string; next_lesson_id: string | null; total: number; done: number }>();

    const pillarProgress = await db
      .prepare(
        `SELECT l.pillar, COUNT(*) AS done FROM progress pr JOIN lessons l ON l.id = pr.lesson_id
         WHERE pr.user_id = ? AND pr.status='completed' GROUP BY l.pillar`,
      )
      .bind(user.id)
      .all();

    const recent = await db
      .prepare(
        `SELECT l.id, l.title, pr.status, pr.updated_at FROM progress pr JOIN lessons l ON l.id = pr.lesson_id
         WHERE pr.user_id = ? ORDER BY pr.updated_at DESC LIMIT 6`,
      )
      .bind(user.id)
      .all();

    // Lazy, cron-free reminder: one reminder when an active learner has been inactive for 3+ days.
    const active = enrollments.results.some((e) => e.next_lesson_id);
    if (active) {
      const last = await db.prepare("SELECT MAX(updated_at) AS t FROM progress WHERE user_id=?").bind(user.id).first<{ t: string | null }>();
      const lastEnroll = await db.prepare("SELECT MAX(created_at) AS t FROM enrollments WHERE user_id=?").bind(user.id).first<{ t: string | null }>();
      const ref = last?.t ?? lastEnroll?.t;
      const stale = ref ? Date.now() - Date.parse(ref.replace(" ", "T") + "Z") > 3 * 86400_000 : false;
      if (stale) {
        const recentReminder = await db
          .prepare("SELECT 1 AS x FROM notifications WHERE user_id=? AND title LIKE 'Pengingat belajar%' AND created_at >= datetime('now','-3 day')")
          .bind(user.id)
          .first();
        if (!recentReminder) {
          await notify(db, user.id, { title: "Pengingat belajar", body: "Sudah beberapa hari sejak aktivitas terakhir Anda. Lanjutkan satu pelajaran singkat hari ini.", link: "/app/learn" });
        }
      }
    }

    const unread = await db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL").bind(user.id).first<{ n: number }>();
    return c.json({ enrollments: enrollments.results, pillarProgress: pillarProgress.results, recent: recent.results, unreadNotifications: unread?.n ?? 0 });
  });

  auth.post("/enrollments", async (c) => {
    const user = needConsent(c);
    const { programId } = await parseBody(c, z.object({ programId: ID }));
    const program = await c.env.DB.prepare("SELECT id, title FROM programs WHERE id=? AND status='published'").bind(programId).first<{ id: string; title: string }>();
    if (!program) throw new HttpError(404, "not_found", "Program tidak ditemukan.");
    const id = newId("enr");
    const res = await c.env.DB.prepare(
      "INSERT INTO enrollments (id, user_id, program_id) VALUES (?, ?, ?) ON CONFLICT(user_id, program_id) DO UPDATE SET status='active'",
    )
      .bind(id, user.id, program.id)
      .run();
    await logEvent(c.env.DB, { actorId: user.id, type: "enrollment.created", entity: "program", entityId: program.id });
    await notify(c.env.DB, user.id, { title: `Selamat bergabung: ${program.title}`, body: "Mulailah dari pelajaran pertama di jalur belajar Anda.", link: "/app/learn" });
    return c.json({ ok: true, changes: res.meta.changes }, 201);
  });

  async function canAccessLesson(env: Bindings, user: AppUser, programId: string): Promise<boolean> {
    if (can(user, "content:read_all")) return true;
    const e = await env.DB.prepare("SELECT 1 AS x FROM enrollments WHERE user_id=? AND program_id=? AND status IN ('active','completed')")
      .bind(user.id, programId)
      .first();
    return !!e;
  }

  auth.get("/lessons/:id", async (c) => {
    const user = c.get("user");
    const lesson = await c.env.DB.prepare(
      `SELECT l.id, l.title, l.summary, l.pillar, l.duration_min, l.program_id, p.title AS program_title, p.slug AS program_slug
       FROM lessons l JOIN programs p ON p.id = l.program_id WHERE l.id=? AND l.status='published'`,
    )
      .bind(c.req.param("id"))
      .first<{ program_id: string }>();
    if (!lesson) throw new HttpError(404, "not_found", "Pelajaran tidak ditemukan.");
    if (!(await canAccessLesson(c.env, user, lesson.program_id))) throw new HttpError(403, "not_enrolled", "Daftar ke program ini untuk membuka pelajaran.");
    const materials = await c.env.DB.prepare(
      "SELECT id, kind, title, body, source_url, ai_generated FROM materials WHERE lesson_id=? AND status='approved' ORDER BY created_at",
    )
      .bind(c.req.param("id"))
      .all();
    const progress = await c.env.DB.prepare("SELECT status, reflection, updated_at FROM progress WHERE user_id=? AND lesson_id=?")
      .bind(user.id, c.req.param("id"))
      .first();
    return c.json({ ...lesson, materials: materials.results, progress });
  });

  auth.post("/progress", async (c) => {
    const user = needConsent(c);
    const body = await parseBody(
      c,
      z.object({ lessonId: ID, status: z.enum(["in_progress", "completed"]), reflection: z.string().trim().max(2000).optional() }),
    );
    const lesson = await c.env.DB.prepare("SELECT id, program_id FROM lessons WHERE id=? AND status='published'").bind(body.lessonId).first<{ program_id: string }>();
    if (!lesson) throw new HttpError(404, "not_found", "Pelajaran tidak ditemukan.");
    if (!(await canAccessLesson(c.env, user, lesson.program_id))) throw new HttpError(403, "not_enrolled", "Daftar ke program ini terlebih dahulu.");
    await c.env.DB.prepare(
      `INSERT INTO progress (id, user_id, lesson_id, status, reflection) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, lesson_id) DO UPDATE SET status=excluded.status,
         reflection=COALESCE(excluded.reflection, progress.reflection), updated_at=datetime('now')`,
    )
      .bind(newId("prg"), user.id, body.lessonId, body.status, body.reflection ?? null)
      .run();
    // Mark enrollment completed when all lessons are done.
    const counts = await c.env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM lessons WHERE program_id=? AND status='published') AS total,
              (SELECT COUNT(*) FROM progress pr JOIN lessons l ON l.id=pr.lesson_id WHERE pr.user_id=? AND l.program_id=? AND pr.status='completed') AS done`,
    )
      .bind(lesson.program_id, user.id, lesson.program_id)
      .first<{ total: number; done: number }>();
    if (counts && counts.total > 0 && counts.done >= counts.total) {
      await c.env.DB.prepare("UPDATE enrollments SET status='completed' WHERE user_id=? AND program_id=?").bind(user.id, lesson.program_id).run();
    }
    await logEvent(c.env.DB, { actorId: user.id, type: `progress.${body.status}`, entity: "lesson", entityId: body.lessonId });
    return c.json({ ok: true, programProgress: counts });
  });

  auth.get("/notifications", async (c) => {
    const rows = await c.env.DB.prepare("SELECT id, title, body, link, read_at, created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 30")
      .bind(c.get("user").id)
      .all();
    return c.json(rows.results);
  });
  auth.post("/notifications/read", async (c) => {
    await c.env.DB.prepare("UPDATE notifications SET read_at=datetime('now') WHERE user_id=? AND read_at IS NULL").bind(c.get("user").id).run();
    return c.json({ ok: true });
  });

  // ---------- Agentic Institution OS ----------
  auth.get("/agents", (c) => {
    const user = c.get("user");
    return c.json(
      Object.values(AGENTS)
        .filter((a) => can(user, a.permission))
        .map((a) => ({ id: a.id, name: a.name, description: a.description, policy: a.policy.kind, needsLesson: a.policy.kind === "material_review" })),
    );
  });

  auth.post("/agents/:id/run", async (c) => {
    const user = needConsent(c);
    const id = c.req.param("id");
    if (!(id in AGENTS)) throw new HttpError(404, "agent_not_found", "Agen tidak ditemukan.");
    const body = await parseBody(c, z.object({ message: trimmed(3, 2000), lessonId: ID.optional() }));
    const result = await runAgent(c.env, user, id as AgentId, body, {
      provider: deps.provider(c.env),
      tools: { search: deps.search },
    });
    return c.json(result);
  });

  auth.get("/agent-tasks", async (c) => {
    const user = c.get("user");
    const all = can(user, "ops:read") && c.req.query("scope") === "all";
    const sql = `SELECT t.id, t.agent, t.status, t.model, t.latency_ms, t.error, t.created_at, ${all ? "u.display_name AS requester" : "NULL AS requester"},
       ${all ? "NULL" : "t.input"} AS input, ${all ? "NULL" : "t.output"} AS output
       FROM agent_tasks t LEFT JOIN users u ON u.id = t.requested_by ${all ? "" : "WHERE t.requested_by = ?"}
       ORDER BY t.created_at DESC LIMIT 50`;
    const stmt = c.env.DB.prepare(sql);
    const rows = await (all ? stmt : stmt.bind(user.id)).all();
    return c.json(rows.results);
  });

  // ---------- Educator / reviewer workspace ----------
  auth.get("/catalog/lessons", async (c) => {
    need(c, "content:read_all");
    const rows = await c.env.DB.prepare(
      `SELECT l.id, l.title, l.pillar, p.title AS program FROM lessons l JOIN programs p ON p.id = l.program_id ORDER BY p.title, l.position`,
    ).all();
    return c.json(rows.results);
  });

  auth.get("/workspace/materials", async (c) => {
    need(c, "content:read_all");
    const status = z.enum(["in_review", "approved", "rejected", "draft"]).catch("in_review").parse(c.req.query("status"));
    const rows = await c.env.DB.prepare(
      `SELECT m.id, m.title, m.body, m.status, m.ai_generated, m.requires_scholar_review, m.created_at, l.title AS lesson, p.title AS program,
              u.display_name AS author
       FROM materials m JOIN lessons l ON l.id=m.lesson_id JOIN programs p ON p.id=l.program_id LEFT JOIN users u ON u.id=m.author_id
       WHERE m.status=? ORDER BY m.created_at DESC LIMIT 50`,
    )
      .bind(status)
      .all();
    return c.json(rows.results);
  });

  auth.post("/materials", async (c) => {
    const user = need(c, "content:draft");
    const body = await parseBody(c, z.object({ lessonId: ID, title: trimmed(3, 200), body: trimmed(20, 12000), sourceUrl: z.string().url().max(500).optional() }));
    const lesson = await c.env.DB.prepare("SELECT id FROM lessons WHERE id=?").bind(body.lessonId).first();
    if (!lesson) throw new HttpError(404, "not_found", "Pelajaran tidak ditemukan.");
    const id = newId("mat");
    const apv = newId("apv");
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO materials (id, lesson_id, kind, title, body, source_url, status, ai_generated, requires_scholar_review, author_id) VALUES (?, ?, 'text', ?, ?, ?, 'in_review', 0, 1, ?)",
      ).bind(id, body.lessonId, body.title, body.body, body.sourceUrl ?? null, user.id),
      c.env.DB.prepare(
        "INSERT INTO approvals (id, kind, ref_id, title, payload, required_permission, requested_by) VALUES (?, 'material', ?, ?, '{}', 'content:review', ?)",
      ).bind(apv, id, `Tinjau materi: ${body.title}`, user.id),
    ]);
    await logEvent(c.env.DB, { actorId: user.id, type: "material.submitted", entity: "material", entityId: id });
    return c.json({ id, approvalId: apv, status: "in_review" }, 201);
  });

  auth.get("/workspace/cohorts", async (c) => {
    const user = need(c, "progress:cohort");
    const scope = user.role === "administrator" ? "" : "WHERE c.educator_id = ?";
    const stmt = c.env.DB.prepare(
      `SELECT c.id, c.name, c.status, c.starts_on, p.title AS program,
        (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id = c.id) AS learners,
        (SELECT COUNT(*) FROM lessons l WHERE l.program_id = c.program_id AND l.status='published') AS lessons,
        (SELECT COUNT(*) FROM progress pr JOIN enrollments e ON e.user_id = pr.user_id JOIN lessons l ON l.id = pr.lesson_id
           WHERE e.cohort_id = c.id AND l.program_id = c.program_id AND pr.status='completed') AS completed
       FROM cohorts c JOIN programs p ON p.id = c.program_id ${scope} ORDER BY c.created_at DESC`,
    );
    const rows = await (scope ? stmt.bind(user.id) : stmt).all();
    return c.json(rows.results);
  });

  // ---------- Human approval queue ----------
  auth.get("/approvals", async (c) => {
    const user = c.get("user");
    const status = z.enum(["pending", "approved", "rejected"]).catch("pending").parse(c.req.query("status"));
    const allowed = permissionsFor(user.role).filter((p) => ["content:review", "escalation:handle", "approval:decide_ops"].includes(p));
    if (user.status !== "active" || allowed.length === 0) return c.json([]);
    const rows = await c.env.DB.prepare(
      `SELECT a.id, a.kind, a.ref_id, a.title, a.payload, a.required_permission, a.status, a.decision_note, a.created_at, a.decided_at,
              u.display_name AS requester
       FROM approvals a LEFT JOIN users u ON u.id = a.requested_by
       WHERE a.status = ? AND a.required_permission IN (${allowed.map(() => "?").join(",")})
       ORDER BY a.created_at DESC LIMIT 50`,
    )
      .bind(status, ...allowed)
      .all<{ kind: string; ref_id: string; payload: string }>();
    // Attach the material body for material reviews so reviewers can read what they approve.
    const out = [];
    for (const r of rows.results) {
      let detail: unknown = null;
      if (r.kind === "material") {
        detail = await c.env.DB.prepare(
          "SELECT m.title, m.body, m.ai_generated, l.title AS lesson FROM materials m JOIN lessons l ON l.id=m.lesson_id WHERE m.id=?",
        )
          .bind(r.ref_id)
          .first();
      }
      out.push({ ...r, payload: safeJson(r.payload), detail });
    }
    return c.json(out);
  });

  auth.post("/approvals/:id/decide", async (c) => {
    const user = c.get("user");
    const body = await parseBody(
      c,
      z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(2000).optional(), response: z.string().trim().max(4000).optional() }),
    );
    const a = await c.env.DB.prepare("SELECT * FROM approvals WHERE id=?").bind(c.req.param("id")).first<{
      id: string;
      kind: string;
      ref_id: string;
      required_permission: Permission;
      status: string;
      requested_by: string | null;
      title: string;
    }>();
    if (!a) throw new HttpError(404, "not_found", "Item persetujuan tidak ditemukan.");
    if (!can(user, a.required_permission)) throw new HttpError(403, "forbidden", "Anda tidak berwenang memutuskan item ini.");
    if (a.status !== "pending") throw new HttpError(409, "already_decided", "Item ini sudah diputuskan.");
    if (a.kind === "escalation" && body.decision === "approved" && !body.response) {
      throw new HttpError(422, "response_required", "Tuliskan tanggapan untuk peserta.");
    }
    const db = c.env.DB;
    const upd = await db
      .prepare("UPDATE approvals SET status=?, decided_by=?, decided_at=datetime('now'), decision_note=? WHERE id=? AND status='pending'")
      .bind(body.decision, user.id, body.note ?? null, a.id)
      .run();
    if (!upd.meta.changes) throw new HttpError(409, "already_decided", "Item ini sudah diputuskan.");

    if (a.kind === "material") {
      await db.batch([
        db.prepare("UPDATE materials SET status=?, reviewed_by=?, reviewed_at=datetime('now'), updated_at=datetime('now') WHERE id=?").bind(
          body.decision,
          user.id,
          a.ref_id,
        ),
        db.prepare("INSERT INTO content_reviews (id, material_id, reviewer_id, decision, notes) VALUES (?, ?, ?, ?, ?)").bind(
          newId("rev"),
          a.ref_id,
          user.id,
          body.decision,
          body.note ?? null,
        ),
      ]);
    } else if (a.kind === "agent_output") {
      await db.prepare("UPDATE agent_tasks SET status=?, updated_at=datetime('now') WHERE id=?").bind(body.decision, a.ref_id).run();
    } else if (a.kind === "escalation") {
      await db.prepare("UPDATE agent_tasks SET status=?, updated_at=datetime('now') WHERE id=?").bind(body.decision === "approved" ? "approved" : "rejected", a.ref_id).run();
      if (a.requested_by && body.decision === "approved" && body.response) {
        await notify(db, a.requested_by, { title: "Tanggapan pendidik untuk pertanyaan Anda", body: body.response, link: "/app/learn" });
      }
    }
    if (a.requested_by && a.requested_by !== user.id && a.kind !== "escalation") {
      await notify(db, a.requested_by, {
        title: body.decision === "approved" ? "Disetujui" : "Ditolak",
        body: `${a.title}${body.note ? " — " + body.note : ""}`,
      });
    }
    await logEvent(db, { actorId: user.id, type: `approval.${body.decision}`, entity: "approval", entityId: a.id, detail: { kind: a.kind } });
    return c.json({ ok: true });
  });

  // ---------- Administration ----------
  auth.get("/admin/overview", async (c) => {
    need(c, "ops:read");
    const db = c.env.DB;
    const n = (sql: string) => db.prepare(sql).first<{ n: number }>().then((r) => r?.n ?? 0);
    const events = await db
      .prepare("SELECT e.type, e.entity, e.created_at, u.display_name AS actor FROM events e LEFT JOIN users u ON u.id=e.actor_id ORDER BY e.created_at DESC LIMIT 25")
      .all();
    const usage = await db.prepare("SELECT scope, count FROM usage_counters WHERE day = date('now') AND scope IN ('ai:global','search:global')").all();
    return c.json({
      counts: {
        users: await n("SELECT COUNT(*) AS n FROM users WHERE status != 'deleted'"),
        activeEnrollments: await n("SELECT COUNT(*) AS n FROM enrollments WHERE status='active'"),
        publishedPrograms: await n("SELECT COUNT(*) AS n FROM programs WHERE status='published'"),
        pendingApprovals: await n("SELECT COUNT(*) AS n FROM approvals WHERE status='pending'"),
        materialsInReview: await n("SELECT COUNT(*) AS n FROM materials WHERE status='in_review'"),
        agentTasks7d: await n("SELECT COUNT(*) AS n FROM agent_tasks WHERE created_at >= datetime('now','-7 day')"),
        failedAgentTasks7d: await n("SELECT COUNT(*) AS n FROM agent_tasks WHERE status='failed' AND created_at >= datetime('now','-7 day')"),
        newContactMessages: await n("SELECT COUNT(*) AS n FROM contact_messages WHERE status='new'"),
      },
      aiUsageToday: usage.results,
      aiLimits: { global: Number(c.env.AI_DAILY_LIMIT_GLOBAL ?? 200), perUser: Number(c.env.AI_DAILY_LIMIT_PER_USER ?? 20), models: [c.env.AI_MODEL_PRIMARY, c.env.AI_MODEL_FALLBACK].filter(Boolean) },
      events: events.results,
    });
  });

  auth.get("/admin/users", async (c) => {
    need(c, "users:manage");
    const rows = await c.env.DB.prepare(
      "SELECT id, email, display_name, role, status, consent_at, created_at FROM users WHERE status != 'deleted' ORDER BY created_at DESC LIMIT 200",
    ).all();
    return c.json(rows.results);
  });

  auth.patch("/admin/users/:id", async (c) => {
    const admin = need(c, "users:manage");
    const body = await parseBody(c, z.object({ role: z.enum(ROLES).optional(), status: z.enum(["active", "suspended"]).optional() }));
    const targetId = c.req.param("id");
    const target = await c.env.DB.prepare("SELECT id, role, status FROM users WHERE id=? AND status != 'deleted'").bind(targetId).first<{ id: string; role: string; status: string }>();
    if (!target) throw new HttpError(404, "not_found", "Pengguna tidak ditemukan.");
    const demoting = target.role === "administrator" && ((body.role && body.role !== "administrator") || body.status === "suspended");
    if (demoting) {
      const admins = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='administrator' AND status='active'").first<{ n: number }>();
      if ((admins?.n ?? 0) <= 1) throw new HttpError(409, "last_admin", "Harus tetap ada minimal satu administrator aktif.");
    }
    const role = body.role && isRole(body.role) ? body.role : target.role;
    const status = body.status ?? target.status;
    await c.env.DB.prepare("UPDATE users SET role=?, status=?, updated_at=datetime('now') WHERE id=?").bind(role, status, targetId).run();
    await logEvent(c.env.DB, { actorId: admin.id, type: "user.updated", entity: "user", entityId: targetId, detail: { from: target.role, role, status } });
    return c.json({ ok: true, role, status });
  });

  auth.get("/admin/programs", async (c) => {
    need(c, "programs:manage");
    const rows = await c.env.DB.prepare(
      `SELECT p.id, p.slug, p.title, p.summary, p.pillar, p.level, p.status,
        (SELECT COUNT(*) FROM lessons l WHERE l.program_id=p.id) AS lessons,
        (SELECT COUNT(*) FROM enrollments e WHERE e.program_id=p.id) AS enrollments
       FROM programs p ORDER BY p.created_at`,
    ).all();
    return c.json(rows.results);
  });

  const ProgramInput = z.object({
    slug: z.string().trim().min(3).max(60).regex(/^[a-z0-9-]+$/),
    title: trimmed(3, 120),
    summary: trimmed(10, 600),
    pillar: PILLAR,
    level: trimmed(3, 40).default("pengenalan"),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
  });

  auth.post("/admin/programs", async (c) => {
    const admin = need(c, "programs:manage");
    const body = await parseBody(c, ProgramInput);
    const id = newId("prg");
    try {
      await c.env.DB.prepare("INSERT INTO programs (id, slug, title, summary, pillar, level, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, body.slug, body.title, body.summary, body.pillar, body.level, body.status, admin.id)
        .run();
    } catch {
      throw new HttpError(409, "slug_taken", "Slug program sudah digunakan.");
    }
    await logEvent(c.env.DB, { actorId: admin.id, type: "program.created", entity: "program", entityId: id });
    return c.json({ id }, 201);
  });

  auth.patch("/admin/programs/:id", async (c) => {
    const admin = need(c, "programs:manage");
    const body = await parseBody(c, ProgramInput.partial().omit({ slug: true }));
    const current = await c.env.DB.prepare("SELECT * FROM programs WHERE id=?").bind(c.req.param("id")).first<Record<string, string>>();
    if (!current) throw new HttpError(404, "not_found", "Program tidak ditemukan.");
    const next = { ...current, ...body };
    await c.env.DB.prepare("UPDATE programs SET title=?, summary=?, pillar=?, level=?, status=?, updated_at=datetime('now') WHERE id=?")
      .bind(next.title, next.summary, next.pillar, next.level, next.status, current.id)
      .run();
    await logEvent(c.env.DB, { actorId: admin.id, type: "program.updated", entity: "program", entityId: current.id, detail: { status: next.status } });
    return c.json({ ok: true });
  });

  auth.post("/admin/lessons", async (c) => {
    const admin = need(c, "programs:manage");
    const body = await parseBody(
      c,
      z.object({ programId: ID, pathTitle: trimmed(3, 120), title: trimmed(3, 160), summary: trimmed(5, 600), pillar: PILLAR, durationMin: z.number().int().min(5).max(180).default(15) }),
    );
    const program = await c.env.DB.prepare("SELECT id FROM programs WHERE id=?").bind(body.programId).first();
    if (!program) throw new HttpError(404, "not_found", "Program tidak ditemukan.");
    let path = await c.env.DB.prepare("SELECT id FROM learning_paths WHERE program_id=? AND title=?").bind(body.programId, body.pathTitle).first<{ id: string }>();
    if (!path) {
      const pos = await c.env.DB.prepare("SELECT COALESCE(MAX(position),0)+1 AS p FROM learning_paths WHERE program_id=?").bind(body.programId).first<{ p: number }>();
      path = { id: newId("pth") };
      await c.env.DB.prepare("INSERT INTO learning_paths (id, program_id, title, pillar, position) VALUES (?, ?, ?, ?, ?)")
        .bind(path.id, body.programId, body.pathTitle, body.pillar, pos?.p ?? 1)
        .run();
    }
    const lpos = await c.env.DB.prepare("SELECT COALESCE(MAX(position),0)+1 AS p FROM lessons WHERE path_id=?").bind(path.id).first<{ p: number }>();
    const id = newId("lsn");
    await c.env.DB.prepare("INSERT INTO lessons (id, path_id, program_id, title, summary, pillar, position, duration_min) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, path.id, body.programId, body.title, body.summary, body.pillar, lpos?.p ?? 1, body.durationMin)
      .run();
    await logEvent(c.env.DB, { actorId: admin.id, type: "lesson.created", entity: "lesson", entityId: id });
    return c.json({ id, pathId: path.id }, 201);
  });

  auth.get("/admin/cohorts", async (c) => {
    need(c, "cohorts:manage");
    const rows = await c.env.DB.prepare(
      `SELECT c.id, c.name, c.status, c.starts_on, c.ends_on, p.title AS program, c.program_id, u.display_name AS educator,
        (SELECT COUNT(*) FROM enrollments e WHERE e.cohort_id=c.id) AS learners
       FROM cohorts c JOIN programs p ON p.id=c.program_id LEFT JOIN users u ON u.id=c.educator_id ORDER BY c.created_at DESC`,
    ).all();
    return c.json(rows.results);
  });

  auth.post("/admin/cohorts", async (c) => {
    const admin = need(c, "cohorts:manage");
    const body = await parseBody(
      c,
      z.object({
        programId: ID,
        name: trimmed(3, 120),
        educatorId: ID.optional(),
        startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        status: z.enum(["planned", "active", "completed", "archived"]).default("planned"),
      }),
    );
    if (body.educatorId) {
      const edu = await c.env.DB.prepare("SELECT role FROM users WHERE id=? AND status='active'").bind(body.educatorId).first<{ role: string }>();
      if (!edu || !["educator", "administrator"].includes(edu.role)) throw new HttpError(422, "invalid_educator", "Pengguna terpilih bukan pendidik aktif.");
    }
    const id = newId("coh");
    await c.env.DB.prepare("INSERT INTO cohorts (id, program_id, name, educator_id, starts_on, status) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, body.programId, body.name, body.educatorId ?? null, body.startsOn ?? null, body.status)
      .run();
    await logEvent(c.env.DB, { actorId: admin.id, type: "cohort.created", entity: "cohort", entityId: id });
    return c.json({ id }, 201);
  });

  auth.post("/admin/cohorts/:id/members", async (c) => {
    const admin = need(c, "cohorts:manage");
    const { userId } = await parseBody(c, z.object({ userId: ID }));
    const cohort = await c.env.DB.prepare("SELECT id, program_id FROM cohorts WHERE id=?").bind(c.req.param("id")).first<{ id: string; program_id: string }>();
    if (!cohort) throw new HttpError(404, "not_found", "Kohort tidak ditemukan.");
    const user = await c.env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active'").bind(userId).first();
    if (!user) throw new HttpError(404, "not_found", "Pengguna tidak ditemukan.");
    await c.env.DB.prepare(
      `INSERT INTO enrollments (id, user_id, program_id, cohort_id) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, program_id) DO UPDATE SET cohort_id=excluded.cohort_id, status='active'`,
    )
      .bind(newId("enr"), userId, cohort.program_id, cohort.id)
      .run();
    await logEvent(c.env.DB, { actorId: admin.id, type: "cohort.member_added", entity: "cohort", entityId: cohort.id });
    return c.json({ ok: true });
  });

  auth.get("/admin/contact", async (c) => {
    need(c, "contact:read");
    const rows = await c.env.DB.prepare("SELECT id, name, email, topic, message, status, created_at FROM contact_messages ORDER BY created_at DESC LIMIT 100").all();
    return c.json(rows.results);
  });

  auth.post("/admin/contact/:id/handled", async (c) => {
    const user = need(c, "contact:read");
    await c.env.DB.prepare("UPDATE contact_messages SET status='handled' WHERE id=?").bind(c.req.param("id")).run();
    await logEvent(c.env.DB, { actorId: user.id, type: "contact.handled", entity: "contact", entityId: c.req.param("id") });
    return c.json({ ok: true });
  });

  api.route("/", auth);
  return api;
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}
