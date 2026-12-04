import { describe, expect, it } from "vitest";
import { setup } from "./helpers/setup";

describe("consent, enrollment, progress", () => {
  it("requires consent before enrolling", async () => {
    const { request, user } = setup();
    const u = await user("l1", "learner", false);
    const res = await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    expect(res.status).toBe(428);
    const consent = await request("/api/me/consent", { method: "POST", token: u.token, json: { version: "2026-12", accept: true } });
    expect(consent.status).toBe(200);
    const again = await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    expect(again.status).toBe(201);
  });

  it("rejects an outdated consent version", async () => {
    const { request, user } = setup();
    const u = await user("l1", "learner", false);
    const res = await request("/api/me/consent", { method: "POST", token: u.token, json: { version: "2020-01", accept: true } });
    expect(res.status).toBe(409);
  });

  it("validates API input", async () => {
    const { request, user } = setup();
    const u = await user("l1");
    expect((await request("/api/enrollments", { method: "POST", token: u.token, body: "{bad", headers: { "content-type": "application/json" } })).status).toBe(400);
    expect((await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "x;DROP TABLE users" } })).status).toBe(422);
    expect((await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_unknown" } })).status).toBe(404);
  });

  it("blocks lessons for non-enrolled learners and allows them after enrollment", async () => {
    const { request, user } = setup();
    const u = await user("l1");
    expect((await request("/api/lessons/lsn_adab_niat", { token: u.token })).status).toBe(403);
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    const res = await request("/api/lessons/lsn_adab_niat", { token: u.token });
    expect(res.status).toBe(200);
    const lesson = (await res.json()) as any;
    expect(lesson.title).toBe("Mengapa niat didahulukan");
    expect(lesson.materials).toEqual([]); // no unapproved materials are exposed
  });

  it("tracks progress, reflections, dashboard and completes the program", async () => {
    const { request, user } = setup();
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    const first = await request("/api/progress", { method: "POST", token: u.token, json: { lessonId: "lsn_adab_niat", status: "completed", reflection: "Saya akan memperbarui niat sebelum belajar." } });
    expect(first.status).toBe(200);

    let dash = (await (await request("/api/dashboard", { token: u.token })).json()) as any;
    expect(dash.enrollments[0]).toMatchObject({ done: 1, total: 4, next_lesson_id: "lsn_adab_guru" });
    expect(dash.pillarProgress).toEqual([{ pillar: "adab", done: 1 }]);
    expect(dash.unreadNotifications).toBe(1); // welcome notification

    for (const id of ["lsn_adab_guru", "lsn_adab_waktu", "lsn_adab_lisan"]) {
      await request("/api/progress", { method: "POST", token: u.token, json: { lessonId: id, status: "completed" } });
    }
    dash = (await (await request("/api/dashboard", { token: u.token })).json()) as any;
    expect(dash.enrollments[0]).toMatchObject({ done: 4, status: "completed", next_lesson_id: null });

    const lesson = (await (await request("/api/lessons/lsn_adab_niat", { token: u.token })).json()) as any;
    expect(lesson.progress.reflection).toBe("Saya akan memperbarui niat sebelum belajar.");
  });

  it("isolates learner data between users", async () => {
    const { request, user } = setup();
    const a = await user("la");
    const b = await user("lb");
    await request("/api/enrollments", { method: "POST", token: a.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    await request("/api/progress", { method: "POST", token: a.token, json: { lessonId: "lsn_adab_niat", status: "completed", reflection: "rahasia A" } });
    const dashB = (await (await request("/api/dashboard", { token: b.token })).json()) as any;
    expect(dashB.enrollments).toEqual([]);
    const exportB = JSON.stringify(await (await request("/api/me/export", { token: b.token })).json());
    expect(exportB).not.toContain("rahasia A");
    expect((await (await request("/api/notifications", { token: b.token })).json()) as unknown[]).toEqual([]);
  });

  it("creates a lazy inactivity reminder once", async () => {
    const { request, user, raw } = setup();
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_kebiasaan_belajar" } });
    raw.prepare("UPDATE enrollments SET created_at = datetime('now','-5 day')").run();
    await request("/api/dashboard", { token: u.token });
    await request("/api/dashboard", { token: u.token });
    const n = raw.prepare("SELECT COUNT(*) AS n FROM notifications WHERE title='Pengingat belajar'").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("marks notifications read", async () => {
    const { request, user } = setup();
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_daya_digital" } });
    await request("/api/notifications/read", { method: "POST", token: u.token });
    const list = (await (await request("/api/notifications", { token: u.token })).json()) as any[];
    expect(list.every((n) => n.read_at)).toBe(true);
  });
});

describe("privacy: export and deletion", () => {
  it("exports the learner's own data", async () => {
    const { request, user } = setup();
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_daya_digital" } });
    const res = await request("/api/me/export", { token: u.token });
    expect(res.headers.get("content-disposition")).toContain("attachment");
    const data = (await res.json()) as any;
    expect(data.profile.id).toBe(u.id);
    expect(data.enrollments).toHaveLength(1);
  });

  it("deletes personal learning data and anonymizes the account", async () => {
    const { request, user, raw } = setup();
    const u = await user("l1");
    await request("/api/enrollments", { method: "POST", token: u.token, json: { programId: "prg_adab_penuntut_ilmu" } });
    await request("/api/progress", { method: "POST", token: u.token, json: { lessonId: "lsn_adab_niat", status: "completed", reflection: "pribadi" } });
    expect((await request("/api/me", { method: "DELETE", token: u.token, json: { confirm: "TIDAK" } })).status).toBe(422);
    const res = await request("/api/me", { method: "DELETE", token: u.token, json: { confirm: "HAPUS" } });
    expect(res.status).toBe(200);
    const row = raw.prepare("SELECT status, email, clerk_user_id FROM users WHERE id=?").get(u.id) as any;
    expect(row).toEqual({ status: "deleted", email: null, clerk_user_id: null });
    expect((raw.prepare("SELECT COUNT(*) AS n FROM progress").get() as any).n).toBe(0);
    expect((raw.prepare("SELECT COUNT(*) AS n FROM enrollments").get() as any).n).toBe(0);
  });

  it("prevents the last administrator from deleting their account", async () => {
    const { request, user } = setup();
    const a = await user("a1", "administrator");
    expect((await request("/api/me", { method: "DELETE", token: a.token, json: { confirm: "HAPUS" } })).status).toBe(409);
  });
});

describe("administration workflows", () => {
  it("creates programs and lessons, publishes, and manages cohorts with scoped educator visibility", async () => {
    const { request, user } = setup();
    const admin = await user("a1", "administrator");
    const edu = await user("e1", "educator");
    const edu2 = await user("e2", "educator");
    const learner = await user("l1");

    const p = await request("/api/admin/programs", { method: "POST", token: admin.token, json: { slug: "tahsin-dasar", title: "Tahsin Dasar", summary: "Program pengenalan membaca dengan baik.", pillar: "ilmu" } });
    expect(p.status).toBe(201);
    const { id: programId } = (await p.json()) as any;
    expect((await request("/api/admin/programs", { method: "POST", token: admin.token, json: { slug: "tahsin-dasar", title: "Dup", summary: "Duplikat slug program.", pillar: "ilmu" } })).status).toBe(409);

    const l = await request("/api/admin/lessons", { method: "POST", token: admin.token, json: { programId, pathTitle: "Pengenalan", title: "Makharijul huruf", summary: "Mengenal tempat keluar huruf.", pillar: "ilmu" } });
    expect(l.status).toBe(201);
    // Draft programs are not public.
    expect((await request("/program/tahsin-dasar")).status).toBe(404);
    await request(`/api/admin/programs/${programId}`, { method: "PATCH", token: admin.token, json: { status: "published" } });
    expect((await request("/program/tahsin-dasar")).status).toBe(200);

    expect((await request("/api/admin/cohorts", { method: "POST", token: admin.token, json: { programId, name: "Kohort X", educatorId: learner.id } })).status).toBe(422);
    const c = await request("/api/admin/cohorts", { method: "POST", token: admin.token, json: { programId, name: "Kohort Rintisan 1", educatorId: edu.id, startsOn: "2027-01-10" } });
    expect(c.status).toBe(201);
    const { id: cohortId } = (await c.json()) as any;
    expect((await request(`/api/admin/cohorts/${cohortId}/members`, { method: "POST", token: admin.token, json: { userId: learner.id } })).status).toBe(200);

    const mine = (await (await request("/api/workspace/cohorts", { token: edu.token })).json()) as any[];
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ name: "Kohort Rintisan 1", learners: 1 });
    const other = (await (await request("/api/workspace/cohorts", { token: edu2.token })).json()) as any[];
    expect(other).toHaveLength(0);
  });

  it("returns an operational overview from real data only", async () => {
    const { request, user } = setup();
    const op = await user("o1", "operator");
    const body = (await (await request("/api/admin/overview", { token: op.token })).json()) as any;
    expect(body.counts).toMatchObject({ users: 1, publishedPrograms: 3, pendingApprovals: 0, agentTasks7d: 0 });
  });
});
