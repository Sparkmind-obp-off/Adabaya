const pillars = [
  {
    id: "adab",
    title: "Adab",
    description: "Menumbuhkan akhlak, etika, tanggung jawab, dan kepedulian dalam kehidupan sehari-hari.",
  },
  {
    id: "ilmu",
    title: "Ilmu",
    description: "Membangun pemahaman melalui pembelajaran yang terstruktur dan ditinjau oleh pendidik yang kompeten.",
  },
  {
    id: "amal",
    title: "Amal",
    description: "Menghubungkan pengetahuan dengan praktik, refleksi, dan kebiasaan baik.",
  },
  {
    id: "daya",
    title: "Daya",
    description: "Mengembangkan kemandirian, keterampilan bermanfaat, dan kontribusi positif.",
  },
] as const;

const landingPage = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#123c32">
  <meta name="description" content="ADABAYA adalah ruang belajar digital untuk menumbuhkan ilmu, adab, amal, dan daya.">
  <title>ADABAYA — Berilmu. Beradab. Berdaya.</title>
  <style>
    :root{color-scheme:light;--ink:#172d27;--muted:#62736c;--green:#123c32;--green2:#1d5949;--cream:#f6f4ec;--paper:#fffefa;--gold:#c69b52;--line:#e5e5d9}
    *{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--cream);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6}
    a{color:inherit;text-decoration:none}.wrap{width:min(1120px,calc(100% - 40px));margin:auto}.nav{height:78px;display:flex;align-items:center;justify-content:space-between}.brand{display:flex;align-items:center;gap:12px;font-weight:800;letter-spacing:.16em}.mark{width:38px;height:38px;border:1px solid #c69b52;border-radius:12px;display:grid;place-items:center;color:var(--gold);font-family:Georgia,serif;font-size:21px}.nav-note{font-size:13px;color:var(--muted)}
    .hero{padding:76px 0 88px;background:radial-gradient(ellipse at 82% 15%,rgba(198,155,82,.16),transparent 30%),linear-gradient(135deg,#f8f6ee 0%,#f0f0e5 100%);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.eyebrow{display:inline-flex;align-items:center;gap:9px;color:var(--green2);font-size:12px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}.eyebrow:before{content:"";width:26px;height:1px;background:var(--gold)}h1{max-width:780px;margin:22px 0 20px;font-family:Georgia,"Times New Roman",serif;font-size:clamp(46px,7vw,82px);line-height:1.02;letter-spacing:-.045em;font-weight:500}h1 em{color:var(--green2);font-weight:400}.lead{max-width:610px;color:var(--muted);font-size:18px;line-height:1.8}.actions{display:flex;gap:13px;flex-wrap:wrap;margin-top:32px}.button{display:inline-flex;align-items:center;justify-content:center;padding:13px 20px;border-radius:7px;font-weight:700;font-size:14px}.primary{background:var(--green);color:white}.secondary{border:1px solid #c9cec2;background:rgba(255,255,255,.4)}.hero-foot{margin-top:58px;display:flex;gap:24px;align-items:center;color:var(--muted);font-size:12px}.hero-foot span{display:flex;align-items:center;gap:8px}.dot{width:5px;height:5px;border-radius:50%;background:var(--gold)}
    section{padding:76px 0}.section-head{max-width:640px;margin-bottom:34px}.kicker{font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#9a783d}.section-head h2{font:500 clamp(32px,4vw,48px)/1.12 Georgia,serif;margin:12px 0}.section-head p{color:var(--muted);margin:0}.pillars{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.pillar{padding:25px 22px;background:var(--paper);border:1px solid var(--line);border-radius:10px;min-height:210px}.number{color:#a17c42;font:italic 18px Georgia,serif}.pillar h3{font:500 25px Georgia,serif;margin:20px 0 8px}.pillar p{font-size:13px;color:var(--muted);margin:0}.manifesto{background:var(--green);color:#f8f5eb;padding:68px 0}.manifesto blockquote{max-width:850px;margin:0;font:400 clamp(28px,4vw,44px)/1.25 Georgia,serif}.manifesto p{color:#c7d1c9;margin:20px 0 0;font-size:13px}.note{padding:25px;background:#eeece1;border:1px solid #dedccd;border-radius:9px;color:#58675f;font-size:13px}.note strong{color:var(--ink)}footer{padding:28px 0;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}.footer-inner{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
    @media(max-width:760px){.hero{padding:56px 0 64px}.pillars{grid-template-columns:repeat(2,1fr)}.hero-foot{flex-wrap:wrap;margin-top:42px}section{padding:58px 0}}@media(max-width:480px){.pillars{grid-template-columns:1fr}.nav-note{display:none}.lead{font-size:16px}}
  </style>
</head>
<body>
  <header class="wrap nav">
    <a class="brand" href="/" aria-label="ADABAYA beranda"><span class="mark">A</span><span>ADABAYA</span></a>
    <span class="nav-note">MELLERBY · DIGITAL LEARNING INITIATIVE</span>
  </header>
  <main>
    <section class="hero">
      <div class="wrap">
        <span class="eyebrow">Digital Pesantren · Ruang Tumbuh Bersama</span>
        <h1>Menumbuhkan ilmu.<br><em>Menghidupkan adab.</em></h1>
        <p class="lead">Ruang belajar digital untuk bertumbuh melalui ilmu yang terarah, adab yang hidup, amal yang nyata, dan daya untuk memberi manfaat.</p>
        <div class="actions">
          <a class="button primary" href="#tentang">Kenali ADABAYA <span aria-hidden="true">&nbsp;→</span></a>
          <a class="button secondary" href="#pilar">Jelajahi pilar pembelajaran</a>
        </div>
        <div class="hero-foot"><span><i class="dot"></i> Berilmu. Beradab. Berdaya.</span><span><i class="dot"></i> Digital-first</span><span><i class="dot"></i> Human-guided learning</span></div>
      </div>
    </section>
    <section id="tentang">
      <div class="wrap">
        <div class="section-head">
          <span class="kicker">Tentang ADABAYA</span>
          <h2>Belajar bukan hanya tentang mengetahui.</h2>
          <p>Kami merancang pengalaman belajar yang menghubungkan pemahaman, pembentukan karakter, praktik, dan kontribusi. Teknologi membantu prosesnya; manusia tetap menjaga arah dan tanggung jawabnya.</p>
        </div>
        <div class="note"><strong>Tahap perintisan:</strong> ADABAYA sedang menyiapkan fondasi program pembelajaran digital nonformal. Informasi program, pendidik, jadwal, dan pendaftaran peserta akan diumumkan setelah siap. ADABAYA tidak mengklaim sebagai lembaga pesantren formal atau lembaga terakreditasi.</div>
      </div>
    </section>
    <section id="pilar">
      <div class="wrap">
        <div class="section-head">
          <span class="kicker">Empat pilar pertumbuhan</span>
          <h2>Empat arah. Satu perjalanan.</h2>
          <p>Kerangka awal ADABAYA untuk membantu peserta menghubungkan apa yang dipelajari dengan bagaimana mereka hidup dan memberi manfaat.</p>
        </div>
        <div class="pillars">
          <article class="pillar"><span class="number">01</span><h3>Adab</h3><p>Menumbuhkan akhlak, etika, tanggung jawab, dan kepedulian.</p></article>
          <article class="pillar"><span class="number">02</span><h3>Ilmu</h3><p>Membangun pemahaman melalui pembelajaran yang terarah dan ditinjau pendidik kompeten.</p></article>
          <article class="pillar"><span class="number">03</span><h3>Amal</h3><p>Menghubungkan pengetahuan dengan praktik, refleksi, dan kebiasaan baik.</p></article>
          <article class="pillar"><span class="number">04</span><h3>Daya</h3><p>Mengembangkan kemandirian, keterampilan bermanfaat, dan kontribusi positif.</p></article>
        </div>
      </div>
    </section>
    <section class="manifesto">
      <div class="wrap"><blockquote>“Ilmu yang menerangi pikiran, adab yang menuntun langkah, amal yang menghadirkan manfaat.”</blockquote><p>ADABAYA · BERILMU. BERADAB. BERDAYA.</p></div>
    </section>
  </main>
  <footer><div class="wrap footer-inner"><span>© ADABAYA · MELLERBY</span><span>Fondasi pembelajaran digital yang bertanggung jawab.</span></div></footer>
</body>
</html>`;

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-frame-options", "DENY");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  headers.set(
    "content-security-policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    let response: Response;

    if (request.method !== "GET" && request.method !== "HEAD") {
      response = new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    } else if (url.pathname === "/" || url.pathname === "/index.html") {
      response = new Response(request.method === "HEAD" ? null : landingPage, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
      });
    } else if (url.pathname === "/api/health") {
      response = json({ status: "ok", service: "adabaya" });
    } else if (url.pathname === "/api/pillars") {
      response = json(pillars);
    } else {
      response = new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    }

    return withSecurityHeaders(response);
  },
};
