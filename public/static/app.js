// ADABAYA authenticated application (no framework, CSP-safe: no inline scripts or eval).
// Identity: Clerk (window.Clerk). Authorization: always enforced server-side by the Worker API.

const root = document.getElementById("app");
const CONSENT_VERSION = document.body.dataset.consentVersion || "2026-12";
const state = { me: null, unread: 0 };

// ---------- utilities ----------
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmtDate = (s) => {
  if (!s) return "";
  const d = new Date(String(s).includes("T") ? s : String(s).replace(" ", "T") + "Z");
  return isNaN(d) ? esc(s) : d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
};
const pct = (done, total) => (total > 0 ? Math.round((done / total) * 100) : 0);
const PILLAR_LABEL = { adab: "Adab", ilmu: "Ilmu", amal: "Amal", daya: "Daya", terpadu: "Terpadu" };
const STATUS_LABEL = {
  pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak", in_review: "Ditinjau", draft: "Draf",
  completed: "Selesai", in_progress: "Berjalan", active: "Aktif", paused: "Jeda", awaiting_approval: "Menunggu persetujuan",
  escalated: "Dieskalasi", failed: "Gagal", running: "Berjalan", suspended: "Ditangguhkan", planned: "Direncanakan",
  published: "Terbit", archived: "Arsip", new: "Baru", handled: "Ditangani",
};
const status = (s) => `<span class="status ${esc(s)}">${esc(STATUS_LABEL[s] || s)}</span>`;
const can = (p) => !!state.me?.permissions?.includes(p);

function toast(message, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind === "error" ? "error" : ""}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

// Clerk Core 3 (vanilla JS): ClerkJS 6 creates window.Clerk; Clerk UI 1 exposes window.__internal_ClerkUICtor.
// Both bundles are loaded from the Clerk Frontend API by the server-rendered page.
const REQUIRED_CLERK_JS_MAJOR = Number(document.body.dataset.clerkJsMajor || "6");

function clerkMajor(version) {
  const m = /^v?(\d+)\.\d+\.\d+/.exec(String(version || ""));
  return m ? Number(m[1]) : NaN;
}

async function waitForClerk(timeoutMs = 20000) {
  const start = Date.now();
  while (!window.Clerk || !window.__internal_ClerkUICtor) {
    if (Date.now() - start > timeoutMs) throw new Error("clerk_unavailable");
    await new Promise((r) => setTimeout(r, 100));
  }
  const clerk = window.Clerk;
  // Refuse to run an outdated (Core 2) ClerkJS even if a cached/old script is served.
  if (clerkMajor(clerk.version) !== REQUIRED_CLERK_JS_MAJOR) throw new Error("clerk_outdated");
  await clerk.load({
    ui: { ClerkUI: window.__internal_ClerkUICtor },
    // Core 3 redirect options (the Core 2 "after*Url" redirect props were removed in Core 3).
    signInFallbackRedirectUrl: "/app",
    signUpFallbackRedirectUrl: "/app",
    afterSignOutUrl: "/",
    signInUrl: "/app",
    signUpUrl: "/app",
  });
  return clerk;
}

class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// Core 3: getToken() throws ClerkOfflineError (code "clerk_offline") when offline instead of returning null.
async function sessionToken() {
  try {
    return await window.Clerk?.session?.getToken();
  } catch (e) {
    if (e && (e.code === "clerk_offline" || e.name === "ClerkOfflineError")) {
      throw new ApiError(0, "offline", "Anda sedang offline. Periksa koneksi internet lalu coba lagi.");
    }
    throw new ApiError(401, "token_error", "Sesi tidak dapat diperbarui. Silakan masuk kembali.");
  }
}

async function api(path, { method = "GET", body } = {}) {
  const token = await sessionToken();
  if (!token) throw new ApiError(401, "unauthenticated", "Sesi berakhir. Silakan masuk kembali.");
  const res = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new ApiError(res.status, data?.error?.code || "error", data?.error?.message || "Terjadi kesalahan.");
    if (res.status === 428) { renderConsent(); }
    throw err;
  }
  return data;
}

async function withBusy(button, fn) {
  if (button) { button.disabled = true; button.setAttribute("aria-busy", "true"); }
  try { return await fn(); }
  catch (e) { toast(e.message || "Terjadi kesalahan.", "error"); }
  finally { if (button) { button.disabled = false; button.removeAttribute("aria-busy"); } }
}

const loading = () => `<div class="panel"><div class="skeleton"></div><div class="skeleton" style="width:70%"></div><div class="skeleton" style="width:50%"></div></div>`;
const errorBox = (e) => `<div class="panel"><p class="alert error" role="alert">${esc(e.message || "Gagal memuat data.")}</p><p><button class="button secondary small" data-action="reload">Coba lagi</button></p></div>`;
const empty = (msg, cta = "") => `<p class="empty">${esc(msg)}</p>${cta}`;

// ---------- navigation ----------
function navItems() {
  const items = [
    { group: "Belajar" },
    { href: "/app", label: "Beranda" },
    { href: "/app/programs", label: "Katalog program" },
    { href: "/app/learn", label: "Jalur belajar saya" },
    { href: "/app/assistant", label: "Asisten belajar" },
    { href: "/app/notifications", label: "Notifikasi", badge: state.unread },
  ];
  if (can("content:read_all") || can("progress:cohort") || can("escalation:handle") || can("approval:decide_ops")) {
    items.push({ group: "Ruang kerja" });
    if (can("content:read_all")) items.push({ href: "/app/workspace", label: "Konten & materi" });
    if (can("progress:cohort")) items.push({ href: "/app/cohorts", label: "Progres kohort" });
    items.push({ href: "/app/approvals", label: "Antrean persetujuan" });
    items.push({ href: "/app/agents", label: "Agentic OS" });
  }
  if (can("ops:read") || can("users:manage")) {
    items.push({ group: "Administrasi" });
    if (can("ops:read")) items.push({ href: "/app/admin", label: "Monitor operasional" });
    if (can("users:manage")) items.push({ href: "/app/admin/users", label: "Pengguna & peran" });
    if (can("programs:manage")) items.push({ href: "/app/admin/programs", label: "Program & pelajaran" });
    if (can("cohorts:manage")) items.push({ href: "/app/admin/cohorts", label: "Kohort" });
    if (can("contact:read")) items.push({ href: "/app/admin/contact", label: "Pesan masuk" });
  }
  items.push({ group: "Akun" }, { href: "/app/account", label: "Akun & privasi" });
  return items;
}

function layout(content) {
  const path = location.pathname.replace(/\/$/, "") || "/app";
  const nav = navItems()
    .map((i) =>
      i.group
        ? `<h3>${esc(i.group)}</h3>`
        : `<a href="${i.href}" data-link ${path === i.href || (i.href !== "/app" && path.startsWith(i.href + "/")) ? 'aria-current="page"' : ""}>${esc(i.label)}${i.badge ? `<span class="badge">${i.badge}</span>` : ""}</a>`,
    )
    .join("");
  const u = state.me.user;
  root.innerHTML = `<div class="app-layout">
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="/"><span class="mark" aria-hidden="true">A</span><span class="brand-text"><b>ADABAYA</b><small>Ruang Belajar</small></span></a>
      <nav class="side-nav" aria-label="Navigasi aplikasi">${nav}</nav>
      <div class="side-user"><div><b>${esc(u.displayName)}</b><br><span class="role">${esc(u.role)}</span></div>
        <button type="button" data-action="signout">Keluar</button></div>
    </aside>
    <div>
      <header class="app-topbar"><a class="brand" href="/app" data-link><span class="mark">A</span><span class="brand-text"><b>ADABAYA</b></span></a>
        <button class="nav-toggle" type="button" data-action="menu" aria-controls="sidebar" aria-expanded="false">Menu</button></header>
      <main class="app-main" id="main">${content}</main>
    </div>
  </div>`;
}

function setMain(html) {
  const main = document.getElementById("main");
  if (main) main.innerHTML = html;
}

function go(path) {
  history.pushState({}, "", path);
  route();
}

// ---------- screens ----------
const routes = [
  [/^\/app\/?$/, viewDashboard],
  [/^\/app\/programs\/?$/, viewPrograms],
  [/^\/app\/learn\/?$/, viewLearn],
  [/^\/app\/lesson\/([A-Za-z0-9_-]+)$/, viewLesson],
  [/^\/app\/assistant\/?$/, viewAssistant],
  [/^\/app\/notifications\/?$/, viewNotifications],
  [/^\/app\/account\/?$/, viewAccount],
  [/^\/app\/workspace\/?$/, viewWorkspace],
  [/^\/app\/cohorts\/?$/, viewCohorts],
  [/^\/app\/approvals\/?$/, viewApprovals],
  [/^\/app\/agents\/?$/, viewAgents],
  [/^\/app\/admin\/?$/, viewAdmin],
  [/^\/app\/admin\/users\/?$/, viewAdminUsers],
  [/^\/app\/admin\/programs\/?$/, viewAdminPrograms],
  [/^\/app\/admin\/cohorts\/?$/, viewAdminCohorts],
  [/^\/app\/admin\/contact\/?$/, viewAdminContact],
];

async function route() {
  if (!state.me) return;
  const path = location.pathname;
  const match = routes.find(([re]) => re.test(path));
  layout(loading());
  window.scrollTo(0, 0);
  if (!match) {
    setMain(`<div class="panel"><h1>Halaman tidak ditemukan</h1><p><a class="button primary" href="/app" data-link>Kembali ke beranda</a></p></div>`);
    return;
  }
  try {
    await match[1](...(path.match(match[0]) || []).slice(1));
  } catch (e) {
    if (e instanceof ApiError && e.status === 428) return;
    if (e instanceof ApiError && e.status === 403) {
      setMain(`<div class="panel"><h1>Akses dibatasi</h1><p class="muted">${esc(e.message)}</p><p><a class="button secondary" href="/app" data-link>Kembali</a></p></div>`);
      return;
    }
    setMain(errorBox(e));
  }
}

const head = (kicker, title, actions = "") =>
  `<div class="app-head"><div><p class="kicker">${esc(kicker)}</p><h1>${esc(title)}</h1></div><div class="toolbar">${actions}</div></div>`;

async function viewDashboard() {
  const d = await api("/dashboard");
  state.unread = d.unreadNotifications;
  layout(loading());
  const pillarMap = Object.fromEntries(d.pillarProgress.map((p) => [p.pillar, p.done]));
  const enrolled = d.enrollments;
  const next = enrolled.find((e) => e.next_lesson_id);
  setMain(`${head("Assalamu'alaikum", `Selamat datang, ${state.me.user.displayName}`)}
    <div class="grid grid-3">
      <section class="panel" style="grid-column: span 2">
        <h2>Lanjutkan belajar</h2>
        ${next
          ? `<p class="muted">${esc(next.title)} · ${next.done}/${next.total} pelajaran</p><div class="progress" aria-label="Progres ${pct(next.done, next.total)}%"><span style="width:${pct(next.done, next.total)}%"></span></div>
             <p style="margin-top:16px"><a class="button primary" href="/app/lesson/${esc(next.next_lesson_id)}" data-link>Buka pelajaran berikutnya →</a></p>`
          : enrolled.length
            ? `<p>Semua pelajaran pada program Anda telah selesai. Masya Allah! Pilih program berikutnya.</p><p><a class="button primary" href="/app/programs" data-link>Lihat katalog</a></p>`
            : empty("Anda belum mengikuti program apa pun.", `<p><a class="button primary" href="/app/programs" data-link>Pilih program pertama</a></p>`)}
      </section>
      <section class="panel"><h2>Pendamping</h2><p class="muted small">Tanyakan cara belajar, navigasi, atau progres Anda. Pertanyaan hukum keagamaan diteruskan ke pendidik.</p>
        <a class="button secondary block" href="/app/assistant" data-link>Buka asisten belajar</a></section>
    </div>
    <h2 style="margin:28px 0 12px;font-size:22px">Pelajaran selesai per pilar</h2>
    <div class="grid grid-4">${["adab", "ilmu", "amal", "daya"]
      .map((p) => `<div class="panel pillar-${p}" style="border-top:3px solid var(--c)"><p class="stat-label">${PILLAR_LABEL[p]}</p><p class="stat">${pillarMap[p] || 0}</p><p class="muted small">pelajaran selesai</p></div>`)
      .join("")}</div>
    <div class="grid grid-2" style="margin-top:16px">
      <section class="panel"><h2>Program saya</h2>${enrolled.length
        ? `<ul class="list">${enrolled.map((e) => `<li><div><div class="list-title">${esc(e.title)}</div><div class="list-sub">${e.done}/${e.total} pelajaran</div></div>${status(e.status)}</li>`).join("")}</ul>`
        : empty("Belum ada program.")}</section>
      <section class="panel"><h2>Aktivitas terbaru</h2>${d.recent.length
        ? `<ul class="list">${d.recent.map((r) => `<li><div><a class="list-title" href="/app/lesson/${esc(r.id)}" data-link>${esc(r.title)}</a><div class="list-sub">${fmtDate(r.updated_at)}</div></div>${status(r.status)}</li>`).join("")}</ul>`
        : empty("Belum ada aktivitas belajar.")}</section>
    </div>`);
}

async function viewPrograms() {
  const [programs, dash] = await Promise.all([fetch("/api/programs").then((r) => r.json()), api("/dashboard")]);
  const mine = new Set(dash.enrollments.map((e) => e.id));
  setMain(`${head("Katalog", "Program pembelajaran")}
    ${programs.length ? `<div class="program-grid">${programs
      .map((p) => `<article class="program-card"><div class="program-meta"><span class="tag tag-${esc(p.pillar)}">${esc(p.pillar)}</span><span>${esc(p.level)}</span><span>${p.lessons} pelajaran</span></div>
        <h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p>
        <div class="toolbar">${mine.has(p.id)
          ? `<span class="status">Terdaftar</span><a class="text-link" href="/app/learn" data-link>Buka jalur →</a>`
          : `<button class="button primary small" data-enroll="${esc(p.id)}">Daftar program</button>`}
          <a class="text-link" href="/program/${esc(p.slug)}" target="_blank" rel="noopener">Silabus</a></div></article>`)
      .join("")}</div>` : empty("Belum ada program yang diterbitkan.")}`);
}

async function viewLearn() {
  const dash = await api("/dashboard");
  if (!dash.enrollments.length) {
    setMain(`${head("Belajar", "Jalur belajar saya")}${empty("Anda belum mengikuti program.", `<p><a class="button primary" href="/app/programs" data-link>Pilih program</a></p>`)}`);
    return;
  }
  const programs = await Promise.all(dash.enrollments.map((e) => fetch(`/api/programs/${encodeURIComponent(e.slug)}`).then((r) => r.json())));
  const done = new Map();
  for (const r of dash.recent) done.set(r.id, r.status);
  // Fetch full status list via lesson endpoints lazily: show status from recent, others as not started.
  setMain(`${head("Belajar", "Jalur belajar saya")}
    ${programs.map((p, i) => {
      const e = dash.enrollments[i];
      const groups = {};
      for (const l of p.lessons || []) (groups[l.path_title] ||= []).push(l);
      return `<section class="panel" style="margin-bottom:16px">
        <div class="app-head" style="margin:0 0 12px"><div><p class="kicker">${esc(PILLAR_LABEL[p.pillar] || p.pillar)}</p><h2 style="margin:4px 0 0">${esc(p.title)}</h2></div>
        <div style="min-width:200px"><p class="muted small" style="margin:0 0 6px">${e.done}/${e.total} selesai</p><div class="progress"><span style="width:${pct(e.done, e.total)}%"></span></div></div></div>
        ${Object.entries(groups).map(([title, lessons]) => `<h3 style="margin:14px 0 6px">${esc(title)}</h3><ul class="list">${lessons
          .map((l) => `<li><div><a class="list-title" href="/app/lesson/${esc(l.id)}" data-link>${esc(l.title)}</a><div class="list-sub">${esc(l.summary)} · ${l.duration_min} mnt</div></div>
            ${l.id === e.next_lesson_id ? `<span class="status pending">Berikutnya</span>` : done.has(l.id) ? status(done.get(l.id)) : ""}</li>`).join("")}</ul>`).join("")}
      </section>`;
    }).join("")}`);
}

async function viewLesson(id) {
  const l = await api(`/lessons/${encodeURIComponent(id)}`);
  const completed = l.progress?.status === "completed";
  setMain(`${head(`${l.program_title} · ${PILLAR_LABEL[l.pillar] || l.pillar}`, l.title, `<a class="button secondary small" href="/app/learn" data-link>← Jalur belajar</a>`)}
    <div class="grid grid-3">
      <article class="panel" style="grid-column: span 2">
        <p class="lead-sm">${esc(l.summary)}</p>
        ${l.materials.length
          ? l.materials.map((m) => `<div class="material"><h3>${esc(m.title)}</h3><div class="lesson-body">${esc(m.body)}</div>
              ${m.source_url ? `<p class="small">Sumber: <a href="${esc(m.source_url)}" target="_blank" rel="noopener nofollow">${esc(m.source_url)}</a></p>` : ""}
              ${m.ai_generated ? `<p class="muted small">Draf disusun dengan bantuan AI dan telah ditinjau serta disetujui oleh peninjau ADABAYA.</p>` : ""}</div>`).join("")
          : `<p class="alert info">Materi pelajaran ini sedang disiapkan dan ditinjau pendidik. Anda tetap dapat mempelajari ringkasannya, berlatih, dan menulis refleksi.</p>`}
      </article>
      <aside class="panel">
        <h2>Amal &amp; refleksi</h2>
        <form class="form" id="progress-form">
          <label>Refleksi singkat (opsional)<textarea name="reflection" maxlength="2000" placeholder="Apa satu hal yang akan Anda praktikkan hari ini?">${esc(l.progress?.reflection || "")}</textarea></label>
          <div class="toolbar">
            <button class="button primary" type="submit" name="status" value="completed">${completed ? "Perbarui refleksi" : "Tandai selesai"}</button>
            ${completed ? "" : `<button class="button secondary" type="submit" name="status" value="in_progress">Simpan</button>`}
          </div>
          ${completed ? `<p class="alert success">Selesai pada ${fmtDate(l.progress.updated_at)}.</p>` : ""}
        </form>
        <p style="margin-top:18px"><a class="text-link" href="/app/assistant?lesson=${esc(l.id)}" data-link>Tanya asisten tentang pelajaran ini →</a></p>
      </aside>
    </div>`);
  document.getElementById("progress-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const btn = ev.submitter;
    const reflection = ev.target.reflection.value.trim();
    withBusy(btn, async () => {
      const r = await api("/progress", { method: "POST", body: { lessonId: l.id, status: btn.value, ...(reflection ? { reflection } : {}) } });
      toast(btn.value === "completed" ? "Pelajaran ditandai selesai." : "Progres disimpan.");
      if (r.programProgress && r.programProgress.done >= r.programProgress.total) toast("Program selesai. Barakallahu fiik!");
      route();
    });
  });
}

function renderAgentMessage(r) {
  const o = r.output || {};
  const answer = o.kind === "content" ? `${o.title}\n\n${o.body}` : o.answer || "";
  const points = (o.points || []).length ? `<ul>${o.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : "";
  const sources = (r.sources || []).length
    ? `<div class="sources"><b>Sumber:</b><ol>${r.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.title)}</a></li>`).join("")}</ol></div>`
    : "";
  const note =
    r.status === "escalated" ? "Diteruskan ke pendamping manusia."
    : r.status === "awaiting_approval" ? (r.materialId ? "Draf tersimpan dan masuk antrean tinjauan reviewer." : "Draf masuk antrean persetujuan manusia.")
    : "";
  return `<div class="msg agent ${r.status === "escalated" ? "escalated" : ""}">${esc(answer)}${points}${sources}
    <div class="meta">${status(r.status)} ${note ? esc(note) + " · " : ""}${r.model ? esc(r.model.replace("@cf/", "")) : "tanpa model (aturan keamanan)"} · Jawaban AI dapat keliru dan bukan fatwa.</div></div>`;
}

async function viewAssistant() {
  const lessonId = new URLSearchParams(location.search).get("lesson");
  const history = await api("/agent-tasks");
  const mine = history.filter((t) => t.agent === "learner_support").slice(0, 10).reverse();
  setMain(`${head("Pendamping belajar", "Asisten belajar ADABAYA")}
    <div class="grid grid-3">
      <section class="panel chat" style="grid-column: span 2">
        <div class="chat-log" id="chat-log">${mine.length
          ? mine.map((t) => {
              const input = safeParse(t.input); const output = safeParse(t.output);
              return `<div class="msg user">${esc(input.message)}</div>${output ? renderAgentMessage({ output, status: t.status, model: t.model, sources: [] }) : `<div class="msg agent">${status(t.status)}</div>`}`;
            }).join("")
          : `<p class="empty">Mulailah dengan pertanyaan seperti “Bagaimana menjaga rutinitas belajar 20 menit?”</p>`}</div>
        <form class="form" id="chat-form">
          ${lessonId ? `<p class="alert info">Konteks: pelajaran yang sedang Anda buka.</p>` : ""}
          <label class="sr">Pertanyaan<textarea name="message" rows="3" maxlength="2000" required placeholder="Tulis pertanyaan Anda…"></textarea></label>
          <div class="toolbar"><button class="button primary" type="submit">Kirim</button><span class="muted small">Jangan menuliskan data pribadi sensitif.</span></div>
        </form>
      </section>
      <aside class="panel"><h2>Batasan asisten</h2><ul class="check-list">
        <li>Membantu cara belajar, navigasi, dan progres.</li><li>Tidak memberi fatwa atau hukum fikih — diteruskan ke pendidik.</li>
        <li>Hal yang menyangkut keselamatan diteruskan ke pendamping manusia.</li><li>Penggunaan dibatasi per hari.</li></ul></aside>
    </div>`);
  const log = document.getElementById("chat-log");
  log.scrollTop = log.scrollHeight;
  document.getElementById("chat-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const message = ev.target.message.value.trim();
    if (message.length < 3) return toast("Pertanyaan terlalu pendek.", "error");
    const btn = ev.submitter;
    log.querySelector(".empty")?.remove();
    log.insertAdjacentHTML("beforeend", `<div class="msg user">${esc(message)}</div><div class="msg agent" id="pending-msg">Sedang menyusun jawaban…</div>`);
    log.scrollTop = log.scrollHeight;
    ev.target.reset();
    withBusy(btn, async () => {
      try {
        const r = await api("/agents/learner_support/run", { method: "POST", body: { message, ...(lessonId ? { lessonId } : {}) } });
        document.getElementById("pending-msg").outerHTML = renderAgentMessage(r);
      } catch (e) {
        document.getElementById("pending-msg").outerHTML = `<div class="msg agent"><span class="alert error">${esc(e.message)}</span></div>`;
      }
      log.scrollTop = log.scrollHeight;
    });
  });
}

const safeParse = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };

async function viewNotifications() {
  const items = await api("/notifications");
  setMain(`${head("Kabar", "Notifikasi", items.some((n) => !n.read_at) ? `<button class="button secondary small" data-action="read-all">Tandai semua dibaca</button>` : "")}
    <section class="panel">${items.length
      ? `<ul class="list">${items.map((n) => `<li><div><div class="list-title">${n.read_at ? "" : "● "}${esc(n.title)}</div><div class="lesson-body small">${esc(n.body)}</div><div class="list-sub">${fmtDate(n.created_at)}</div></div>
          ${n.link ? `<a class="text-link" href="${esc(n.link)}" data-link>Buka →</a>` : ""}</li>`).join("")}</ul>`
      : empty("Belum ada notifikasi.")}</section>`);
}

async function viewAccount() {
  const me = state.me;
  setMain(`${head("Akun", "Akun & privasi")}
    <div class="grid grid-2">
      <section class="panel"><h2>Profil</h2>
        <ul class="list"><li><span class="muted">Nama</span><b>${esc(me.user.displayName)}</b></li><li><span class="muted">Email</span><b>${esc(me.user.email || "-")}</b></li>
        <li><span class="muted">Peran</span>${status(me.user.role)}</li><li><span class="muted">Persetujuan privasi</span><span>${me.consent.acceptedAt ? `Versi ${esc(me.consent.version)} · ${fmtDate(me.consent.acceptedAt)}` : "Belum"}</span></li></ul>
        <p style="margin-top:16px" class="toolbar"><button class="button secondary" data-action="profile">Kelola akun (Clerk)</button><button class="button ghost" data-action="signout">Keluar</button></p>
        <p class="muted small">Perubahan nama/email dilakukan di pengelolaan akun Clerk dan diterapkan pada sesi berikutnya.</p></section>
      <section class="panel"><h2>Data Anda</h2>
        <p class="muted">Unduh salinan data belajar Anda dalam format JSON, atau hapus akun beserta data belajar Anda.</p>
        <p class="toolbar"><button class="button secondary" data-action="export">Unduh data saya</button><button class="button danger" data-action="delete-account">Hapus akun</button></p>
        <p class="muted small">Lihat <a href="/privasi" target="_blank" rel="noopener">Kebijakan Privasi</a>.</p></section>
    </div>`);
}

async function viewWorkspace() {
  const tab = new URLSearchParams(location.search).get("status") || "in_review";
  const [materials, lessons] = await Promise.all([api(`/workspace/materials?status=${tab}`), api("/catalog/lessons")]);
  const lessonOptions = lessons.map((l) => `<option value="${esc(l.id)}">${esc(l.program)} — ${esc(l.title)}</option>`).join("");
  setMain(`${head("Ruang kerja pendidik", "Konten & materi")}
    <div class="grid grid-2">
      ${can("content:draft") ? `<section class="panel"><h2>Tulis materi</h2><form class="form" id="material-form">
        <label>Pelajaran<select name="lessonId" required>${lessonOptions}</select></label>
        <label>Judul<input name="title" required minlength="3" maxlength="200"></label>
        <label>Isi materi<textarea name="body" rows="8" required minlength="20" maxlength="12000"></textarea></label>
        <label>URL sumber (opsional)<input name="sourceUrl" type="url" maxlength="500"></label>
        <button class="button primary" type="submit">Kirim untuk ditinjau</button></form></section>` : ""}
      ${can("agent:content_ops") ? `<section class="panel"><h2>Draf dengan Agen Konten</h2><p class="muted small">Agen menyusun draf lalu mengirimnya ke antrean tinjauan. Draf tidak pernah terbit tanpa persetujuan peninjau.</p>
        <form class="form" id="draft-form"><label>Pelajaran<select name="lessonId" required>${lessonOptions}</select></label>
        <label>Arahan<textarea name="message" rows="4" required minlength="3" maxlength="2000" placeholder="Contoh: Susun materi pengantar tentang menjaga amanah waktu untuk remaja, dengan 3 contoh praktik."></textarea></label>
        <button class="button primary" type="submit">Buat draf</button></form></section>` : ""}
    </div>
    <section class="panel" style="margin-top:16px"><h2>Materi</h2>
      <div class="tabs">${["in_review", "approved", "rejected"].map((s) => `<button data-tab="${s}" aria-pressed="${s === tab}">${STATUS_LABEL[s]}</button>`).join("")}</div>
      ${materials.length ? `<ul class="list">${materials.map((m) => `<li style="display:block"><div class="toolbar" style="justify-content:space-between"><div><div class="list-title">${esc(m.title)}</div>
        <div class="list-sub">${esc(m.program)} · ${esc(m.lesson)} · ${m.ai_generated ? "Draf AI" : "Ditulis manusia"} · ${esc(m.author || "-")} · ${fmtDate(m.created_at)}</div></div>${status(m.status)}</div>
        <details><summary class="small">Lihat isi</summary><div class="preview">${esc(m.body)}</div></details></li>`).join("")}</ul>` : empty("Tidak ada materi pada status ini.")}
      ${can("content:review") ? `<p><a class="button secondary small" href="/app/approvals" data-link>Buka antrean persetujuan →</a></p>` : ""}
    </section>`);
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => go(`/app/workspace?status=${b.dataset.tab}`)));
  document.getElementById("material-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target;
    withBusy(ev.submitter, async () => {
      await api("/materials", { method: "POST", body: { lessonId: f.lessonId.value, title: f.title.value, body: f.body.value, ...(f.sourceUrl.value ? { sourceUrl: f.sourceUrl.value } : {}) } });
      toast("Materi dikirim ke antrean tinjauan.");
      route();
    });
  });
  document.getElementById("draft-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target;
    withBusy(ev.submitter, async () => {
      toast("Agen sedang menyusun draf…");
      const r = await api("/agents/content_ops/run", { method: "POST", body: { lessonId: f.lessonId.value, message: f.message.value } });
      toast(r.materialId ? "Draf tersimpan dan menunggu tinjauan." : "Agen selesai.");
      route();
    });
  });
}

async function viewCohorts() {
  const cohorts = await api("/workspace/cohorts");
  setMain(`${head("Pendampingan", "Progres kohort")}
    <section class="panel">${cohorts.length
      ? `<div class="table-wrap"><table class="data"><thead><tr><th>Kohort</th><th>Program</th><th>Peserta</th><th>Rata-rata selesai</th><th>Status</th></tr></thead><tbody>
        ${cohorts.map((c) => { const avg = c.learners && c.lessons ? pct(c.completed, c.learners * c.lessons) : 0;
          return `<tr><td>${esc(c.name)}</td><td>${esc(c.program)}</td><td>${c.learners}</td><td><div class="progress" style="min-width:120px"><span style="width:${avg}%"></span></div><span class="small muted">${avg}%</span></td><td>${status(c.status)}</td></tr>`; }).join("")}
        </tbody></table></div><p class="muted small">Hanya data agregat kohort yang ditugaskan kepada Anda.</p>`
      : empty("Belum ada kohort yang ditugaskan kepada Anda.")}</section>`);
}

async function viewApprovals() {
  const tab = new URLSearchParams(location.search).get("status") || "pending";
  const items = await api(`/approvals?status=${tab}`);
  const KIND = { material: "Tinjauan materi", escalation: "Eskalasi", agent_output: "Keluaran agen" };
  setMain(`${head("Human-in-the-loop", "Antrean persetujuan")}
    <div class="tabs">${["pending", "approved", "rejected"].map((s) => `<button data-tab="${s}" aria-pressed="${s === tab}">${STATUS_LABEL[s]}</button>`).join("")}</div>
    ${items.length ? items.map((a) => {
      const p = a.payload || {};
      const body = a.kind === "material" && a.detail ? `<p class="list-sub">Pelajaran: ${esc(a.detail.lesson)} · ${a.detail.ai_generated ? "Draf AI — periksa dalil & rujukan" : "Ditulis manusia"}</p><div class="preview">${esc(a.detail.title)}\n\n${esc(a.detail.body)}</div>`
        : a.kind === "escalation" ? `<p class="list-sub">Kategori: ${esc(p.category)}</p><div class="preview">${esc(p.question || "(dihapus atas permintaan peserta)")}</div>`
        : `<div class="preview">${esc(p.answer || "")}${(p.points || []).map((x) => `\n• ${esc(x)}`).join("")}</div>`;
      return `<section class="panel" style="margin-bottom:14px"><div class="toolbar" style="justify-content:space-between"><div><p class="kicker">${esc(KIND[a.kind] || a.kind)}</p><h3>${esc(a.title)}</h3>
        <p class="list-sub">Diajukan ${esc(a.requester || "-")} · ${fmtDate(a.created_at)}</p></div>${status(a.status)}</div>${body}
        ${a.status === "pending" ? `<form class="form" data-decide="${esc(a.id)}" data-kind="${esc(a.kind)}" style="margin-top:12px">
          ${a.kind === "escalation" ? `<label>Tanggapan untuk peserta<textarea name="response" rows="3" maxlength="4000"></textarea></label>` : ""}
          <label>Catatan keputusan (opsional)<input name="note" maxlength="2000"></label>
          <div class="toolbar"><button class="button primary" type="submit" value="approved">${a.kind === "escalation" ? "Kirim tanggapan" : "Setujui"}</button><button class="button secondary" type="submit" value="rejected">${a.kind === "escalation" ? "Tutup tanpa tanggapan" : "Tolak"}</button></div></form>`
          : `<p class="muted small">Diputuskan ${fmtDate(a.decided_at)}${a.decision_note ? ` · ${esc(a.decision_note)}` : ""}</p>`}</section>`;
    }).join("") : empty("Tidak ada item pada antrean ini.")}`);
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => go(`/app/approvals?status=${b.dataset.tab}`)));
  document.querySelectorAll("[data-decide]").forEach((f) =>
    f.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const decision = ev.submitter.value;
      const body = { decision, ...(f.note.value ? { note: f.note.value } : {}), ...(f.response && f.response.value ? { response: f.response.value } : {}) };
      withBusy(ev.submitter, async () => { await api(`/approvals/${f.dataset.decide}/decide`, { method: "POST", body }); toast("Keputusan tersimpan."); route(); });
    }),
  );
}

async function viewAgents() {
  const [agents, tasks] = await Promise.all([api("/agents"), api(`/agent-tasks${can("ops:read") ? "?scope=all" : ""}`)]);
  const POLICY = { direct: "Langsung ke peminta", approval: "Wajib persetujuan manusia", material_review: "Masuk tinjauan reviewer" };
  const runnable = agents.filter((a) => a.id !== "learner_support" && !a.needsLesson);
  setMain(`${head("Agentic Institution OS", "Agen & tugas")}
    <div class="grid grid-2">
      <section class="panel"><h2>Agen yang dapat Anda gunakan</h2><ul class="list">${agents.map((a) => `<li style="display:block"><div class="list-title">${esc(a.name)}</div><div class="list-sub">${esc(a.description)}</div><div class="small" style="margin-top:4px">${status(a.policy === "direct" ? "active" : "pending")} ${esc(POLICY[a.policy])}</div></li>`).join("")}</ul></section>
      <section class="panel"><h2>Jalankan agen</h2>${runnable.length ? `<form class="form" id="agent-form">
        <label>Agen<select name="agent">${runnable.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join("")}</select></label>
        <label>Permintaan<textarea name="message" rows="4" required minlength="3" maxlength="2000" placeholder="Contoh: Buat ringkasan status operasional hari ini dan tiga prioritas tindakan."></textarea></label>
        <button class="button primary" type="submit">Jalankan</button></form><div id="agent-result" style="margin-top:14px"></div>` : empty("Tidak ada agen tambahan untuk peran Anda. Agen Konten tersedia di halaman Konten & materi.")}</section>
    </div>
    <section class="panel" style="margin-top:16px"><h2>Riwayat tugas agen${can("ops:read") ? " (seluruh lembaga)" : ""}</h2>${tasks.length
      ? `<div class="table-wrap"><table class="data"><thead><tr><th>Waktu</th><th>Agen</th>${can("ops:read") ? "<th>Peminta</th>" : ""}<th>Status</th><th>Model</th><th>Latensi</th></tr></thead><tbody>
        ${tasks.map((t) => `<tr><td>${fmtDate(t.created_at)}</td><td>${esc(t.agent)}</td>${can("ops:read") ? `<td>${esc(t.requester || "-")}</td>` : ""}<td>${status(t.status)}${t.error ? ` <span class="small muted">${esc(t.error)}</span>` : ""}</td><td class="small">${esc((t.model || "-").replace("@cf/", ""))}</td><td>${t.latency_ms ? `${(t.latency_ms / 1000).toFixed(1)} dtk` : "-"}</td></tr>`).join("")}
        </tbody></table></div>` : empty("Belum ada tugas agen.")}</section>`);
  document.getElementById("agent-form")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const out = document.getElementById("agent-result");
    out.innerHTML = `<p class="muted">Agen sedang bekerja…</p>`;
    withBusy(ev.submitter, async () => {
      try {
        const r = await api(`/agents/${f.agent.value}/run`, { method: "POST", body: { message: f.message.value } });
        out.innerHTML = `<div class="chat-log">${renderAgentMessage(r)}</div>`;
      } catch (e) { out.innerHTML = `<p class="alert error">${esc(e.message)}</p>`; }
    });
  });
}

async function viewAdmin() {
  const o = await api("/admin/overview");
  const c = o.counts;
  const used = Object.fromEntries(o.aiUsageToday.map((u) => [u.scope, u.count]));
  const tiles = [["Pengguna", c.users], ["Pendaftaran aktif", c.activeEnrollments], ["Program terbit", c.publishedPrograms], ["Menunggu persetujuan", c.pendingApprovals, "/app/approvals"],
    ["Materi ditinjau", c.materialsInReview, "/app/workspace"], ["Tugas agen (7 hari)", c.agentTasks7d, "/app/agents"], ["Tugas agen gagal (7 hari)", c.failedAgentTasks7d, "/app/agents"], ["Pesan baru", c.newContactMessages, "/app/admin/contact"]];
  setMain(`${head("Administrasi", "Monitor operasional")}
    <div class="grid grid-4">${tiles.map(([label, n, href]) => `<div class="panel"><p class="stat-label">${esc(label)}</p><p class="stat">${n}</p>${href ? `<a class="text-link small" href="${href}" data-link>Buka →</a>` : ""}</div>`).join("")}</div>
    <div class="grid grid-2" style="margin-top:16px">
      <section class="panel"><h2>Penggunaan AI hari ini</h2>
        <p>Inferensi: <b>${used["ai:global"] || 0}</b> / ${o.aiLimits.global} permintaan (batas per pengguna ${o.aiLimits.perUser}/hari)</p>
        <div class="progress"><span style="width:${pct(used["ai:global"] || 0, o.aiLimits.global)}%"></span></div>
        <p style="margin-top:12px">Pencarian web: <b>${used["search:global"] || 0}</b> / 30</p>
        <p class="muted small">Model: ${o.aiLimits.models.map(esc).join(" → ")}. Tidak ada fallback ke penyedia berbayar.</p></section>
      <section class="panel"><h2>Jejak audit terbaru</h2>${o.events.length ? `<ul class="list">${o.events.map((e) => `<li><div><div class="list-title small">${esc(e.type)}</div><div class="list-sub">${esc(e.actor || "sistem")} · ${fmtDate(e.created_at)}</div></div></li>`).join("")}</ul>` : empty("Belum ada peristiwa.")}</section>
    </div>`);
}

async function viewAdminUsers() {
  const users = await api("/admin/users");
  const ROLES = ["learner", "educator", "reviewer", "operator", "administrator"];
  setMain(`${head("Administrasi", "Pengguna & peran")}
    <section class="panel"><div class="table-wrap"><table class="data"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Bergabung</th><th>ID</th></tr></thead><tbody>
    ${users.map((u) => `<tr><td>${esc(u.display_name)}</td><td>${esc(u.email || "-")}</td>
      <td><select data-user="${esc(u.id)}" data-field="role" aria-label="Peran ${esc(u.display_name)}">${ROLES.map((r) => `<option ${r === u.role ? "selected" : ""}>${r}</option>`).join("")}</select></td>
      <td><select data-user="${esc(u.id)}" data-field="status" aria-label="Status ${esc(u.display_name)}">${["active", "suspended"].map((s) => `<option value="${s}" ${s === u.status ? "selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select></td>
      <td class="small">${fmtDate(u.created_at)}</td><td class="small muted">${esc(u.id)}</td></tr>`).join("")}
    </tbody></table></div><p class="muted small">Peran ditetapkan di server ADABAYA; klaim peran dari peramban tidak pernah dipercaya. Minimal satu administrator aktif harus tersisa.</p></section>`);
  document.querySelectorAll("select[data-user]").forEach((s) =>
    s.addEventListener("change", () => withBusy(s, async () => {
      await api(`/admin/users/${s.dataset.user}`, { method: "PATCH", body: { [s.dataset.field]: s.value } });
      toast("Pengguna diperbarui.");
    }).finally(() => route())),
  );
}

async function viewAdminPrograms() {
  const programs = await api("/admin/programs");
  const pillarOpts = ["adab", "ilmu", "amal", "daya", "terpadu"].map((p) => `<option value="${p}">${PILLAR_LABEL[p]}</option>`).join("");
  setMain(`${head("Administrasi", "Program & pelajaran")}
    <section class="panel"><div class="table-wrap"><table class="data"><thead><tr><th>Program</th><th>Pilar</th><th>Pelajaran</th><th>Peserta</th><th>Status</th></tr></thead><tbody>
      ${programs.map((p) => `<tr><td><b>${esc(p.title)}</b><div class="small muted">/${esc(p.slug)}</div></td><td>${esc(PILLAR_LABEL[p.pillar])}</td><td>${p.lessons}</td><td>${p.enrollments}</td>
        <td><select data-program="${esc(p.id)}" aria-label="Status ${esc(p.title)}">${["draft", "published", "archived"].map((s) => `<option value="${s}" ${s === p.status ? "selected" : ""}>${STATUS_LABEL[s]}</option>`).join("")}</select></td></tr>`).join("")}
    </tbody></table></div></section>
    <div class="grid grid-2" style="margin-top:16px">
      <section class="panel"><h2>Program baru</h2><form class="form" id="program-form">
        <label>Judul<input name="title" required minlength="3" maxlength="120"></label>
        <label>Slug (huruf kecil, angka, tanda hubung)<input name="slug" required pattern="[a-z0-9-]{3,60}"></label>
        <label>Ringkasan<textarea name="summary" required minlength="10" maxlength="600"></textarea></label>
        <label>Pilar<select name="pillar">${pillarOpts}</select></label>
        <label>Tingkat<input name="level" value="pengenalan" maxlength="40"></label>
        <button class="button primary" type="submit">Simpan sebagai draf</button></form></section>
      <section class="panel"><h2>Pelajaran baru</h2><form class="form" id="lesson-form">
        <label>Program<select name="programId">${programs.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select></label>
        <label>Jalur belajar (baru atau yang ada)<input name="pathTitle" required minlength="3" maxlength="120"></label>
        <label>Judul pelajaran<input name="title" required minlength="3" maxlength="160"></label>
        <label>Ringkasan<textarea name="summary" required minlength="5" maxlength="600"></textarea></label>
        <label>Pilar<select name="pillar">${pillarOpts}</select></label>
        <label>Durasi (menit)<input name="durationMin" type="number" min="5" max="180" value="15"></label>
        <button class="button primary" type="submit">Tambah pelajaran</button></form></section>
    </div>`);
  document.querySelectorAll("select[data-program]").forEach((s) =>
    s.addEventListener("change", () => withBusy(s, async () => { await api(`/admin/programs/${s.dataset.program}`, { method: "PATCH", body: { status: s.value } }); toast("Status program diperbarui."); })),
  );
  document.getElementById("program-form").addEventListener("submit", (ev) => {
    ev.preventDefault(); const f = ev.target;
    withBusy(ev.submitter, async () => {
      await api("/admin/programs", { method: "POST", body: { title: f.title.value, slug: f.slug.value, summary: f.summary.value, pillar: f.pillar.value, level: f.level.value || "pengenalan" } });
      toast("Program dibuat sebagai draf."); route();
    });
  });
  document.getElementById("lesson-form").addEventListener("submit", (ev) => {
    ev.preventDefault(); const f = ev.target;
    withBusy(ev.submitter, async () => {
      await api("/admin/lessons", { method: "POST", body: { programId: f.programId.value, pathTitle: f.pathTitle.value, title: f.title.value, summary: f.summary.value, pillar: f.pillar.value, durationMin: Number(f.durationMin.value) } });
      toast("Pelajaran ditambahkan."); route();
    });
  });
}

async function viewAdminCohorts() {
  const [cohorts, programs, users] = await Promise.all([api("/admin/cohorts"), api("/admin/programs"), api("/admin/users")]);
  const educators = users.filter((u) => ["educator", "administrator"].includes(u.role) && u.status === "active");
  setMain(`${head("Administrasi", "Kohort")}
    <section class="panel">${cohorts.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Kohort</th><th>Program</th><th>Pendidik</th><th>Peserta</th><th>Mulai</th><th>Status</th><th>Tambah peserta</th></tr></thead><tbody>
      ${cohorts.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.program)}</td><td>${esc(c.educator || "-")}</td><td>${c.learners}</td><td>${esc(c.starts_on || "-")}</td><td>${status(c.status)}</td>
        <td><form class="toolbar" data-cohort="${esc(c.id)}"><select name="userId" aria-label="Pilih peserta">${users.map((u) => `<option value="${esc(u.id)}">${esc(u.display_name)}</option>`).join("")}</select><button class="button small secondary" type="submit">Tambah</button></form></td></tr>`).join("")}
      </tbody></table></div>` : empty("Belum ada kohort.")}</section>
    <section class="panel" style="margin-top:16px"><h2>Kohort baru</h2><form class="form" id="cohort-form">
      <div class="grid grid-2"><label>Nama<input name="name" required minlength="3" maxlength="120"></label>
      <label>Program<select name="programId">${programs.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select></label>
      <label>Pendidik<select name="educatorId"><option value="">— belum ditentukan —</option>${educators.map((u) => `<option value="${esc(u.id)}">${esc(u.display_name)}</option>`).join("")}</select></label>
      <label>Tanggal mulai<input name="startsOn" type="date"></label></div>
      <button class="button primary" type="submit">Buat kohort</button></form></section>`);
  document.getElementById("cohort-form").addEventListener("submit", (ev) => {
    ev.preventDefault(); const f = ev.target;
    withBusy(ev.submitter, async () => {
      await api("/admin/cohorts", { method: "POST", body: { name: f.name.value, programId: f.programId.value, ...(f.educatorId.value ? { educatorId: f.educatorId.value } : {}), ...(f.startsOn.value ? { startsOn: f.startsOn.value } : {}) } });
      toast("Kohort dibuat."); route();
    });
  });
  document.querySelectorAll("form[data-cohort]").forEach((f) => f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    withBusy(ev.submitter, async () => { await api(`/admin/cohorts/${f.dataset.cohort}/members`, { method: "POST", body: { userId: f.userId.value } }); toast("Peserta ditambahkan ke kohort."); route(); });
  }));
}

async function viewAdminContact() {
  const items = await api("/admin/contact");
  setMain(`${head("Administrasi", "Pesan masuk")}
    <section class="panel">${items.length ? `<ul class="list">${items.map((m) => `<li style="display:block"><div class="toolbar" style="justify-content:space-between"><div><div class="list-title">${esc(m.name)} · <span class="muted">${esc(m.email)}</span></div><div class="list-sub">${esc(m.topic)} · ${fmtDate(m.created_at)}</div></div>
      <div class="toolbar">${status(m.status)}${m.status === "new" ? `<button class="button small secondary" data-handled="${esc(m.id)}">Tandai ditangani</button>` : ""}</div></div><div class="preview" style="margin-top:8px">${esc(m.message)}</div></li>`).join("")}</ul>` : empty("Belum ada pesan.")}</section>`);
  document.querySelectorAll("[data-handled]").forEach((b) => b.addEventListener("click", () => withBusy(b, async () => { await api(`/admin/contact/${b.dataset.handled}/handled`, { method: "POST" }); route(); })));
}

// ---------- consent & auth screens ----------
function renderConsent() {
  root.innerHTML = `<div class="auth-screen"><div class="auth-card card" style="text-align:left;justify-items:stretch">
    <span class="mark" style="justify-self:center">A</span><h1 style="text-align:center">Persetujuan privasi</h1>
    <p class="muted">Sebelum belajar, mohon baca <a href="/privasi" target="_blank" rel="noopener">Kebijakan Privasi</a> dan <a href="/ketentuan" target="_blank" rel="noopener">Syarat &amp; Ketentuan</a> (versi ${esc(CONSENT_VERSION)}).</p>
    <ul class="small"><li>Kami menyimpan nama, email, progres, refleksi, dan percakapan dengan asisten.</li><li>Pertanyaan keagamaan &amp; sensitif dapat dibaca pendidik untuk ditindaklanjuti.</li><li>Anda dapat mengunduh atau menghapus data kapan saja.</li><li>Peserta di bawah 18 tahun memerlukan persetujuan orang tua/wali.</li></ul>
    <form class="form" id="consent-form"><label class="check-row"><input type="checkbox" name="accept" required> Saya telah membaca dan menyetujui kebijakan di atas.</label>
    <div class="toolbar"><button class="button primary" type="submit">Setuju &amp; lanjutkan</button><button class="button ghost" type="button" data-action="signout">Keluar</button></div></form></div></div>`;
  document.getElementById("consent-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    withBusy(ev.submitter, async () => {
      await api("/me/consent", { method: "POST", body: { version: CONSENT_VERSION, accept: true } });
      await boot();
    });
  });
}

function renderSignIn(clerk, mode = "signin") {
  root.innerHTML = `<div class="auth-screen"><div class="auth-card">
    <a class="brand" href="/"><span class="mark">A</span><span class="brand-text"><b>ADABAYA</b><small>Digital Pesantren</small></span></a>
    <h1>${mode === "signin" ? "Masuk ke ruang belajar" : "Buat akun ADABAYA"}</h1>
    <p class="muted">${mode === "signin" ? "Belum punya akun?" : "Sudah punya akun?"} <button class="button ghost" type="button" data-action="${mode === "signin" ? "to-signup" : "to-signin"}">${mode === "signin" ? "Daftar" : "Masuk"}</button></p>
    <div id="clerk-mount"></div><p class="muted small"><a href="/">← Kembali ke beranda</a></p></div></div>`;
  const el = document.getElementById("clerk-mount");
  // Core 3 SignInProps/SignUpProps routing is "path" | "hash"; hash keeps the SPA on /app.
  const opts = { routing: "hash", fallbackRedirectUrl: "/app", forceRedirectUrl: "/app" };
  if (mode === "signin") clerk.mountSignIn(el, opts); else clerk.mountSignUp(el, opts);
}

function renderAuthError(message) {
  root.innerHTML = `<div class="auth-screen"><div class="auth-card card"><span class="mark">A</span><h1>Ruang belajar belum dapat dibuka</h1>
    <p class="alert error" role="alert">${esc(message)}</p><p class="toolbar" style="justify-content:center"><button class="button primary" data-action="reload">Coba lagi</button><a class="button secondary" href="/">Beranda</a></p></div></div>`;
}

async function boot() {
  let clerk;
  try { clerk = await waitForClerk(); }
  catch (e) {
    if (e && e.message === "clerk_outdated") { renderAuthError("Versi SDK Clerk yang dimuat sudah usang. Muat ulang halaman (Ctrl+Shift+R) untuk memuat versi terbaru."); return; }
    renderAuthError("Layanan autentikasi tidak dapat dimuat. Periksa koneksi Anda, atau domain ini belum diizinkan oleh konfigurasi Clerk Production."); return;
  }
  if (!clerk.user) { renderSignIn(clerk); return; }
  try {
    state.me = await api("/me");
  } catch (e) {
    if (e.status === 401) { await clerk.signOut(); renderSignIn(clerk); return; }
    renderAuthError(e.message); return;
  }
  if (state.me.consent.required) { renderConsent(); return; }
  await route();
}

// ---------- global events ----------
document.addEventListener("click", async (ev) => {
  const link = ev.target.closest("a[data-link]");
  if (link && link.origin === location.origin && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault();
    document.getElementById("sidebar")?.classList.remove("open");
    go(link.pathname + link.search);
    return;
  }
  const btn = ev.target.closest("[data-action],[data-enroll]");
  if (!btn) return;
  const action = btn.dataset.action;
  if (btn.dataset.enroll) {
    return withBusy(btn, async () => { await api("/enrollments", { method: "POST", body: { programId: btn.dataset.enroll } }); toast("Pendaftaran berhasil."); go("/app/learn"); });
  }
  if (action === "reload") return location.reload();
  if (action === "menu") { const s = document.getElementById("sidebar"); const open = s.classList.toggle("open"); btn.setAttribute("aria-expanded", String(open)); return; }
  if (action === "signout") return window.Clerk?.signOut({ redirectUrl: "/" });
  if (action === "to-signup") return renderSignIn(window.Clerk, "signup");
  if (action === "to-signin") return renderSignIn(window.Clerk, "signin");
  if (action === "profile") return window.Clerk?.openUserProfile();
  if (action === "read-all") return withBusy(btn, async () => { await api("/notifications/read", { method: "POST" }); state.unread = 0; route(); });
  if (action === "export") {
    return withBusy(btn, async () => {
      const data = await api("/me/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: "adabaya-data-saya.json" });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  if (action === "delete-account") {
    const confirmText = prompt('Penghapusan bersifat permanen. Ketik HAPUS untuk mengonfirmasi.');
    if (confirmText !== "HAPUS") return toast("Penghapusan dibatalkan.");
    return withBusy(btn, async () => {
      await api("/me", { method: "DELETE", body: { confirm: "HAPUS" } });
      toast("Akun dihapus.");
      await window.Clerk?.signOut({ redirectUrl: "/" });
    });
  }
});
window.addEventListener("popstate", route);

boot();
