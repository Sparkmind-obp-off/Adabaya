# ADABAYA

**Digital Pesantren**  
**Berilmu. Beradab. Berdaya.**

ADABAYA is a digital-first, nonformal Islamic learning initiative under MELLERBY. It is designed to begin as an accessible online learning program and grow through a carefully governed Agentic Institution OS.

## Current stage

Foundation build. A first public landing page and read-only Worker endpoints are in the repository. The comprehensive product and delivery blueprint is documented. Nothing has been deployed to Cloudflare or connected to the purchased domain.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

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

## Product documentation

- [Master Product Blueprint](docs/MASTER_PRODUCT_BLUEPRINT.md)
- [Vision, Mission & Brand](docs/VISION_MISSION_AND_BRAND.md)
- [Product Strategy & Business Model](docs/PRODUCT_STRATEGY_AND_BUSINESS_MODEL.md)
- [Product Brief](docs/PRODUCT_BRIEF.md)
- [Information Architecture & UX](docs/INFORMATION_ARCHITECTURE_AND_UX.md)
- [Customer Journey & Onboarding](docs/CUSTOMER_JOURNEY_AND_ONBOARDING.md)
- [UI Design System](docs/UI_DESIGN_SYSTEM.md)
- [Frontend Specification](docs/FRONTEND_SPECIFICATION.md)
- [Backend & Data Architecture](docs/BACKEND_AND_DATA_ARCHITECTURE.md)
- [Identity, Authentication & AI Provider Architecture](docs/IDENTITY_AUTH_AND_AI_PROVIDER_ARCHITECTURE.md)
- [Agentic Institution OS](docs/AGENTIC_INSTITUTION_OS.md)
- [Agent Runtime & Provider Integrations](docs/AGENT_RUNTIME_AND_PROVIDER_INTEGRATIONS.md)
- [Content & Learning Operations](docs/CONTENT_AND_LEARNING_OPERATIONS.md)
- [Security, Privacy & Safeguarding](docs/SECURITY_PRIVACY_AND_SAFEGUARDING.md)
- [Analytics & Success Metrics](docs/ANALYTICS_AND_SUCCESS_METRICS.md)
- [Testing & Release Gates](docs/TESTING_AND_RELEASE_GATES.md)
- [Product & Delivery Roadmap](docs/ROADMAP.md)
