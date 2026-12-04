import { Hono } from "hono";
import { html } from "hono/html";
import { z } from "zod";
import { consumeQuota, logEvent } from "../db/repo";
import type { AppEnv } from "../env";
import { newId, sha256Hex } from "../lib/http";
import { FAQ, HOW_IT_WORKS, PILLARS } from "./content";
import { page, pageHero } from "./layout";

type ProgramRow = { slug: string; title: string; summary: string; pillar: string; level: string; lessons: number };

const pillarCards = () => html`<div class="pillars">
  ${PILLARS.map(
    (p) => html`<article class="pillar pillar-${p.id}"><span class="number">${p.number}</span><h3>${p.title}</h3><p>${p.description}</p></article>`,
  )}
</div>`;

const programCard = (p: ProgramRow) => html`<article class="program-card">
  <div class="program-meta"><span class="tag tag-${p.pillar}">${p.pillar.toUpperCase()}</span><span>${p.level}</span><span>${p.lessons} pelajaran</span></div>
  <h3><a href="/program/${p.slug}">${p.title}</a></h3>
  <p>${p.summary}</p>
  <a class="text-link" href="/program/${p.slug}">Lihat silabus →</a>
</article>`;

async function listPrograms(db: D1Database): Promise<ProgramRow[]> {
  const rows = await db
    .prepare(
      `SELECT p.slug, p.title, p.summary, p.pillar, p.level,
        (SELECT COUNT(*) FROM lessons l WHERE l.program_id=p.id AND l.status='published') AS lessons
       FROM programs p WHERE p.status='published' ORDER BY p.created_at, p.slug`,
    )
    .all<ProgramRow>();
  return rows.results;
}

export function publicRoutes() {
  const app = new Hono<AppEnv>();

  app.get("/", async (c) => {
    const programs = await listPrograms(c.env.DB).catch(() => []);
    return c.html(
      page(c.env, {
        title: "ADABAYA",
        path: "/",
        body: html`<main id="main">
  <section class="hero">
    <div class="wrap hero-grid">
      <div>
        <span class="eyebrow">Digital Pesantren · MELLERBY</span>
        <h1>Menumbuhkan ilmu.<br><em>Menghidupkan adab.</em></h1>
        <p class="lead">Ruang belajar digital nonformal untuk bertumbuh melalui ilmu yang terarah, adab yang hidup, amal yang nyata, dan daya untuk memberi manfaat.</p>
        <div class="actions">
          <a class="button primary" href="/app">Mulai belajar →</a>
          <a class="button secondary" href="/program">Lihat program</a>
        </div>
        <ul class="hero-foot" aria-label="Prinsip">
          <li>Berilmu. Beradab. Berdaya.</li><li>Digital-first</li><li>Konten ditinjau pendidik manusia</li>
        </ul>
      </div>
      <aside class="hero-card" aria-label="Ringkasan">
        <p class="kicker">Tahap perintisan</p>
        <p class="hero-card-title">Program rintisan terbuka tanpa biaya.</p>
        <p class="muted small">ADABAYA adalah program pembelajaran digital nonformal. Bukan lembaga pesantren formal dan tidak mengklaim akreditasi.</p>
        <a class="text-link" href="/cara-kerja">Bagaimana ADABAYA bekerja →</a>
      </aside>
    </div>
  </section>
  <section id="pilar"><div class="wrap">
    <div class="section-head"><span class="kicker">Empat pilar pertumbuhan</span><h2>Empat arah. Satu perjalanan.</h2>
    <p>Seluruh program dan pelajaran ADABAYA disusun menurut empat pilar ini.</p></div>
    ${pillarCards()}
  </div></section>
  <section class="band"><div class="wrap">
    <div class="section-head"><span class="kicker">Program</span><h2>Mulai dari langkah yang jelas.</h2></div>
    ${programs.length ? html`<div class="program-grid">${programs.map(programCard)}</div>` : html`<p class="empty">Program sedang disiapkan. Silakan kembali lagi segera.</p>`}
  </div></section>
  <section><div class="wrap two-col">
    <div class="section-head"><span class="kicker">Agentic Institution OS</span><h2>Teknologi membantu. Manusia bertanggung jawab.</h2>
    <p>Agen AI ADABAYA membantu navigasi belajar, penyusunan draf materi, riset, dan operasional lembaga. Setiap materi keagamaan, konten publik, dan kasus sensitif melewati persetujuan manusia.</p></div>
    <ul class="check-list">
      <li>AI tidak memberikan fatwa atau keputusan hukum keagamaan.</li>
      <li>Draf materi AI selalu masuk antrean tinjauan pendidik.</li>
      <li>Pertanyaan sensitif diteruskan ke pendamping manusia.</li>
      <li>Data peserta minimal, dapat diunduh dan dihapus.</li>
    </ul>
  </div></section>
  <section class="manifesto"><div class="wrap"><blockquote>“Ilmu yang menerangi pikiran, adab yang menuntun langkah, amal yang menghadirkan manfaat.”</blockquote><p>ADABAYA · BERILMU. BERADAB. BERDAYA.</p></div></section>
</main>`,
      }),
    );
  });

  app.get("/tentang", (c) =>
    c.html(
      page(c.env, {
        title: "Tentang ADABAYA",
        path: "/tentang",
        body: html`<main id="main">${pageHero("Tentang ADABAYA", "Belajar bukan hanya tentang mengetahui.", "ADABAYA adalah Digital Pesantren nonformal di bawah MELLERBY yang menghubungkan pemahaman, pembentukan karakter, praktik, dan kontribusi.")}
<section><div class="wrap prose">
  <h2>Siapa kami</h2>
  <p>ADABAYA dirintis sebagai lembaga belajar digital-first: tanpa kampus fisik, tanpa asrama, dan dengan biaya operasional serendah mungkin. Lembaga ini dijalankan oleh pendiri tunggal yang didukung agen AI dan kolaborator manusia yang kompeten.</p>
  <h2>Status lembaga</h2>
  <p>ADABAYA saat ini adalah <strong>program pembelajaran nonformal</strong>. ADABAYA tidak mengklaim sebagai pesantren formal, tidak memiliki izin pendidikan formal, dan tidak terakreditasi. Kami akan menyampaikan secara terbuka jika status tersebut berubah.</p>
  <h2>Otoritas keagamaan</h2>
  <p>AI tidak menetapkan otoritas keagamaan. Validasi kurikulum keagamaan dan bimbingan sensitif menjadi tanggung jawab pendidik manusia yang kompeten. Setiap materi keagamaan yang dibantu AI wajib ditinjau sebelum terbit.</p>
  <h2>Bagian dari MELLERBY</h2>
  <p>ADABAYA adalah inisiatif pendidikan di bawah payung merek MELLERBY.</p>
  <p><a class="button primary" href="/visi-misi">Baca visi &amp; misi</a></p>
</div></section></main>`,
      }),
    ),
  );

  app.get("/visi-misi", (c) =>
    c.html(
      page(c.env, {
        title: "Visi & Misi",
        path: "/visi-misi",
        body: html`<main id="main">${pageHero("Visi & Misi", "Berilmu. Beradab. Berdaya.", "Arah yang menuntun setiap program, keputusan, dan teknologi di ADABAYA.")}
<section><div class="wrap two-col">
  <div class="prose"><h2>Visi</h2><p class="statement">Menjadi ruang belajar digital yang menumbuhkan insan berilmu, beradab, dan berdaya — terjangkau dari mana saja.</p></div>
  <div class="prose"><h2>Misi</h2><ol class="mission-list">
    <li>Menyelenggarakan pembelajaran terstruktur yang dapat diikuti siapa saja secara daring.</li>
    <li>Menempatkan adab sebagai fondasi, bukan pelengkap, dari setiap proses belajar.</li>
    <li>Menghubungkan ilmu dengan amal melalui praktik dan refleksi yang konsisten.</li>
    <li>Membangun kemandirian dan keterampilan bermanfaat bagi keluarga dan masyarakat.</li>
    <li>Memanfaatkan teknologi secara bertanggung jawab dengan pengawasan manusia yang akuntabel.</li>
  </ol></div>
</div></section></main>`,
      }),
    ),
  );

  app.get("/pilar", (c) =>
    c.html(
      page(c.env, {
        title: "Empat Pilar Pembelajaran",
        path: "/pilar",
        body: html`<main id="main">${pageHero("Empat pilar", "Adab, Ilmu, Amal, Daya.", "Kerangka yang menghubungkan apa yang dipelajari dengan bagaimana peserta hidup dan memberi manfaat.")}
<section><div class="wrap pillar-detail">
  ${PILLARS.map(
    (p) => html`<article class="pillar-row pillar-${p.id}" id="${p.id}"><span class="number">${p.number}</span><div><h2>${p.title}</h2><p class="lead-sm">${p.description}</p><p>${p.detail}</p></div></article>`,
  )}
</div></section></main>`,
      }),
    ),
  );

  app.get("/program", async (c) => {
    const programs = await listPrograms(c.env.DB).catch(() => []);
    return c.html(
      page(c.env, {
        title: "Program Pembelajaran",
        path: "/program",
        body: html`<main id="main">${pageHero("Program", "Program pembelajaran", "Setiap program terdiri dari jalur belajar bertahap. Daftar gratis untuk membuka pelajaran dan mencatat progres Anda.")}
<section><div class="wrap">${programs.length ? html`<div class="program-grid">${programs.map(programCard)}</div>` : html`<p class="empty">Belum ada program yang diterbitkan.</p>`}</div></section></main>`,
      }),
    );
  });

  app.get("/program/:slug", async (c) => {
    const program = await c.env.DB.prepare("SELECT id, slug, title, summary, pillar, level FROM programs WHERE slug=? AND status='published'")
      .bind(c.req.param("slug"))
      .first<{ id: string; title: string; summary: string; pillar: string; level: string }>();
    if (!program) return c.notFound();
    const lessons = await c.env.DB.prepare(
      `SELECT l.title, l.summary, l.pillar, l.duration_min, lp.title AS path_title FROM lessons l JOIN learning_paths lp ON lp.id=l.path_id
       WHERE l.program_id=? AND l.status='published' ORDER BY lp.position, l.position`,
    )
      .bind(program.id)
      .all<{ title: string; summary: string; pillar: string; duration_min: number; path_title: string }>();
    const groups = new Map<string, typeof lessons.results>();
    for (const l of lessons.results) groups.set(l.path_title, [...(groups.get(l.path_title) ?? []), l]);
    return c.html(
      page(c.env, {
        title: program.title,
        description: program.summary,
        path: `/program/${c.req.param("slug")}`,
        body: html`<main id="main">${pageHero(`Program · ${program.pillar.toUpperCase()} · ${program.level}`, program.title, program.summary)}
<section><div class="wrap two-col wide-left">
  <div>${[...groups.entries()].map(
    ([path, items], i) => html`<div class="syllabus-block"><h2><span class="number">${String(i + 1).padStart(2, "0")}</span> ${path}</h2><ol class="syllabus">
      ${items.map((l) => html`<li><div><b>${l.title}</b><p>${l.summary}</p></div><span class="tag tag-${l.pillar}">${l.pillar}</span><span class="muted small">${l.duration_min} mnt</span></li>`)}
    </ol></div>`,
  )}</div>
  <aside class="side-card"><p class="kicker">Ikuti program</p><p><b>${lessons.results.length} pelajaran</b> dalam ${groups.size} jalur belajar.</p>
  <p class="muted small">Pendaftaran gratis. Anda perlu membuat akun dan menyetujui kebijakan privasi.</p>
  <a class="button primary block" href="/app/programs">Daftar &amp; mulai belajar</a></aside>
</div></section></main>`,
      }),
    );
  });

  app.get("/cara-kerja", (c) =>
    c.html(
      page(c.env, {
        title: "Cara Kerja ADABAYA",
        path: "/cara-kerja",
        body: html`<main id="main">${pageHero("Cara kerja", "Bagaimana ADABAYA bekerja", "Dari pendaftaran hingga refleksi harian — sederhana, bertahap, dan didampingi.")}
<section><div class="wrap"><ol class="steps">${HOW_IT_WORKS.map((s) => html`<li><span class="step-n">${s.step}</span><h3>${s.title}</h3><p>${s.text}</p></li>`)}</ol></div></section>
<section class="band"><div class="wrap two-col">
  <div class="section-head"><span class="kicker">Peran manusia &amp; AI</span><h2>Siapa melakukan apa</h2></div>
  <table class="role-table"><thead><tr><th>Peran</th><th>Tanggung jawab</th></tr></thead><tbody>
    <tr><td>Peserta</td><td>Belajar, berlatih, menulis refleksi.</td></tr>
    <tr><td>Pendidik</td><td>Menyusun &amp; memvalidasi materi, mendampingi kohort, menjawab eskalasi.</td></tr>
    <tr><td>Peninjau</td><td>Meninjau dan menyetujui materi sebelum terbit.</td></tr>
    <tr><td>Operator</td><td>Menjalankan operasional, pesan masuk, dan persetujuan konten publik.</td></tr>
    <tr><td>Agen AI</td><td>Membantu draf, ringkasan, navigasi, dan riset — tanpa wewenang keputusan keagamaan.</td></tr>
  </tbody></table>
</div></section></main>`,
      }),
    ),
  );

  app.get("/faq", (c) =>
    c.html(
      page(c.env, {
        title: "Pertanyaan Umum",
        path: "/faq",
        body: html`<main id="main">${pageHero("FAQ", "Pertanyaan yang sering diajukan", "Belum menemukan jawaban? Hubungi kami melalui halaman kontak.")}
<section><div class="wrap faq-list">${FAQ.map((f) => html`<details class="faq-item"><summary>${f.q}</summary><p>${f.a}</p></details>`)}
<p><a class="button secondary" href="/kontak">Hubungi kami</a></p></div></section></main>`,
      }),
    ),
  );

  app.get("/kontak", (c) => {
    const status = c.req.query("status");
    return c.html(
      page(c.env, {
        title: "Kontak",
        path: "/kontak",
        body: html`<main id="main">${pageHero("Kontak", "Hubungi ADABAYA", "Pertanyaan, masukan, atau minat bergabung sebagai pendidik — kami membaca setiap pesan.")}
<section><div class="wrap two-col">
  <form class="card form" method="post" action="/kontak" novalidate>
    ${status === "ok" ? html`<p class="alert success" role="status">Terima kasih. Pesan Anda sudah kami terima.</p>` : ""}
    ${status === "invalid" ? html`<p class="alert error" role="alert">Mohon lengkapi nama, email yang valid, dan pesan (minimal 10 karakter).</p>` : ""}
    ${status === "limited" ? html`<p class="alert error" role="alert">Terlalu banyak pesan dari jaringan Anda hari ini. Coba lagi besok.</p>` : ""}
    <label>Nama<input name="name" required maxlength="120" autocomplete="name"></label>
    <label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
    <label>Topik<select name="topic"><option value="umum">Umum</option><option value="program">Program</option><option value="pendidik">Bergabung sebagai pendidik</option><option value="privasi">Privasi &amp; data</option><option value="kerja-sama">Kerja sama</option></select></label>
    <label>Pesan<textarea name="message" rows="6" required minlength="10" maxlength="4000"></textarea></label>
    <label class="hp" aria-hidden="true">Jangan diisi<input name="website" tabindex="-1" autocomplete="off"></label>
    <p class="muted small">Dengan mengirim, Anda setuju pesan disimpan untuk ditindaklanjuti sesuai <a href="/privasi">Kebijakan Privasi</a>.</p>
    <button class="button primary" type="submit">Kirim pesan</button>
  </form>
  <aside class="prose"><h2>Saluran lain</h2><p>Untuk urusan data pribadi (akses, koreksi, penghapusan), pilih topik <b>Privasi &amp; data</b>. Peserta terdaftar juga dapat mengunduh atau menghapus datanya sendiri dari halaman Akun.</p><p class="muted">Domain resmi: adabaya.biz.id</p></aside>
</div></section></main>`,
      }),
    );
  });

  app.post("/kontak", async (c) => {
    const form = await c.req.parseBody();
    if (typeof form.website === "string" && form.website.length > 0) return c.redirect("/kontak?status=ok", 303);
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().toLowerCase().email().max(200),
        topic: z.enum(["umum", "program", "pendidik", "privasi", "kerja-sama"]).catch("umum"),
        message: z.string().trim().min(10).max(4000),
      })
      .safeParse(form);
    if (!parsed.success) return c.redirect("/kontak?status=invalid", 303);
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    const key = `contact:${(await sha256Hex(ip)).slice(0, 24)}`;
    if (!(await consumeQuota(c.env.DB, key, 5))) return c.redirect("/kontak?status=limited", 303);
    const id = newId("msg");
    await c.env.DB.prepare("INSERT INTO contact_messages (id, name, email, topic, message) VALUES (?, ?, ?, ?, ?)")
      .bind(id, parsed.data.name, parsed.data.email, parsed.data.topic, parsed.data.message)
      .run();
    await logEvent(c.env.DB, { type: "contact.received", entity: "contact", entityId: id, detail: { topic: parsed.data.topic } });
    return c.redirect("/kontak?status=ok", 303);
  });

  app.get("/privasi", (c) =>
    c.html(
      page(c.env, {
        title: "Kebijakan Privasi",
        path: "/privasi",
        body: html`<main id="main">${pageHero("Legal", "Kebijakan Privasi", `Versi ${c.env.CONSENT_VERSION ?? "2026-12"}. Kami mengumpulkan sesedikit mungkin data dan menjelaskan penggunaannya secara terbuka.`)}
<section><div class="wrap prose">
  <h2>1. Pengendali data</h2><p>ADABAYA, inisiatif pendidikan di bawah MELLERBY, melalui domain adabaya.biz.id.</p>
  <h2>2. Data yang kami kumpulkan</h2><ul>
    <li><b>Identitas akun</b>: nama dan alamat email, dikelola oleh penyedia identitas Clerk.</li>
    <li><b>Data belajar</b>: program yang diikuti, kohort, status pelajaran, dan refleksi yang Anda tulis.</li>
    <li><b>Interaksi asisten AI</b>: pertanyaan dan jawaban asisten, disimpan agar dapat ditinjau dan ditindaklanjuti pendidik.</li>
    <li><b>Pesan kontak</b>: nama, email, dan isi pesan yang Anda kirim.</li>
    <li><b>Catatan audit</b>: peristiwa sistem (misalnya persetujuan konten) tanpa isi pesan pribadi.</li></ul>
  <h2>3. Tujuan penggunaan</h2><p>Menyediakan layanan belajar, mencatat progres, memberikan pendampingan, menjaga keamanan, dan memenuhi akuntabilitas lembaga. Kami tidak menjual data dan tidak menggunakannya untuk iklan.</p>
  <h2>4. Pemrosesan oleh AI</h2><p>Pertanyaan kepada asisten diproses oleh model AI di Cloudflare Workers AI. Pertanyaan bertopik hukum keagamaan atau keselamatan diteruskan ke pendamping manusia. Jangan menuliskan data sensitif yang tidak perlu (misalnya nomor identitas atau data kesehatan).</p>
  <h2>5. Pihak pemroses</h2><ul><li>Clerk — autentikasi dan manajemen akun.</li><li>Cloudflare — hosting, basis data (D1), dan inferensi AI.</li><li>Tavily — pencarian web oleh agen riset internal (tidak menerima data peserta).</li></ul>
  <h2>6. Retensi</h2><p>Data belajar disimpan selama akun aktif. Saat akun dihapus, progres, pendaftaran, notifikasi, dan isi percakapan AI dihapus atau dikosongkan; catatan audit hanya menyimpan pengenal pseudonim. Pesan kontak disimpan paling lama 12 bulan.</p>
  <h2>7. Hak Anda</h2><p>Anda dapat mengakses dan mengunduh data (Akun → Unduh data), mengoreksi nama/email melalui pengelolaan akun Clerk, menarik persetujuan, dan menghapus akun (Akun → Hapus akun). Permintaan lain dapat dikirim melalui halaman <a href="/kontak">Kontak</a> dengan topik Privasi &amp; data.</p>
  <h2>8. Anak-anak</h2><p>Peserta di bawah 18 tahun harus mendaftar dengan pengetahuan dan persetujuan orang tua atau wali.</p>
  <h2>9. Perubahan</h2><p>Jika kebijakan berubah secara material, kami akan meminta persetujuan ulang sebelum Anda melanjutkan belajar.</p>
</div></section></main>`,
      }),
    ),
  );

  app.get("/ketentuan", (c) =>
    c.html(
      page(c.env, {
        title: "Syarat & Ketentuan",
        path: "/ketentuan",
        body: html`<main id="main">${pageHero("Legal", "Syarat & Ketentuan", "Ketentuan penggunaan layanan ADABAYA.")}
<section><div class="wrap prose">
  <h2>1. Sifat layanan</h2><p>ADABAYA menyediakan program pembelajaran digital nonformal. Penyelesaian program tidak setara dengan ijazah atau sertifikasi pendidikan formal.</p>
  <h2>2. Akun</h2><p>Anda bertanggung jawab menjaga keamanan akun. Satu akun untuk satu orang. Kami dapat menangguhkan akun yang melanggar ketentuan.</p>
  <h2>3. Adab bermuamalah</h2><p>Peserta wajib menjaga kesopanan, tidak menyebarkan ujaran kebencian, tidak melecehkan peserta atau pendidik, dan tidak menyalahgunakan asisten AI.</p>
  <h2>4. Konten AI</h2><p>Jawaban asisten AI bersifat bantuan umum, dapat keliru, dan bukan fatwa atau nasihat profesional. Untuk hukum keagamaan, rujuklah pendidik yang kompeten. Materi resmi ADABAYA adalah materi yang telah disetujui peninjau.</p>
  <h2>5. Batas penggunaan</h2><p>Untuk menjaga keberlanjutan layanan, penggunaan asisten AI dibatasi per hari.</p>
  <h2>6. Hak kekayaan intelektual</h2><p>Materi ADABAYA hanya untuk penggunaan belajar pribadi kecuali dinyatakan lain.</p>
  <h2>7. Perubahan layanan</h2><p>Layanan dalam tahap perintisan dan dapat berubah. Perubahan penting akan diumumkan.</p>
  <h2>8. Kontak</h2><p>Hubungi kami melalui halaman <a href="/kontak">Kontak</a>.</p>
</div></section></main>`,
      }),
    ),
  );

  return app;
}
