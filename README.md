# ADABAYA

**Digital Pesantren**  
**Berilmu. Beradab. Berdaya.**

ADABAYA is a digital-first, nonformal Islamic learning initiative under MELLERBY. It is designed to begin as an accessible online learning program and grow through a carefully governed Agentic Institution OS.

## Current stage

Foundation build. A first public landing page and read-only Worker endpoints are in the repository. Nothing has been deployed to Cloudflare or connected to the purchased domain.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Wrangler.

## Verify

```bash
npm test
npm run typecheck
```

## Available routes

- `GET /` — public ADABAYA landing page.
- `GET /api/health` — minimal service health response.
- `GET /api/pillars` — the four learning pillars as structured data.

## Principles

- Start nonformal and digital-first. Do not claim formal pesantren status or accreditation unless legally established.
- Human-led religious authority: AI may assist learning operations, but qualified human scholars/educators validate religious content and handle sensitive guidance.
- Human safeguarding: participant safety, complaints, safeguarding, and high-stakes decisions require accountable human oversight.
- Privacy by default: collect the minimum participant data needed; never expose private learner records.
- Rp0-first: no paid services, actors, APIs, subscriptions, or credits without explicit approval.
- Build in small verifiable increments. No production database changes or deployment without explicit approval.

## Initial learning pillars

1. **Adab** — character, ethics, and conduct.
2. **Ilmu** — structured learning and understanding.
3. **Amal** — practice and reflection.
4. **Daya** — independence, useful skills, and positive contribution.

## Planned foundation

- Public information site and program catalogue.
- Learner onboarding and consent.
- Cohort and learning-path management.
- Progress tracking with privacy controls.
- Human educator review and mentorship workflows.
- Agentic operations for reminders, scheduling, support triage, and routine administration.

See [Product Brief](docs/PRODUCT_BRIEF.md), [Architecture](docs/ARCHITECTURE.md), [Agent Runtime & Provider Integrations](docs/AGENT_RUNTIME_AND_PROVIDER_INTEGRATIONS.md), and [Roadmap](docs/ROADMAP.md).
