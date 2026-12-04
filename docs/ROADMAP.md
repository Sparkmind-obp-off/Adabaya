# ADABAYA — Product & Delivery Roadmap

Roadmap status reflects repository evidence, not aspiration. A checkbox is complete only when implementation and verification evidence exist.

## Phase 0 — Identity and repository foundation
- [x] Record product identity, nonformal digital-first scope and guardrails.
- [x] Create initial TypeScript Cloudflare Worker foundation and public landing route.
- [x] Add health and learning-pillar read endpoints.
- [x] Add initial test suite source.
- [x] Document runtime/provider integration direction.
- [x] Create product, UX, architecture, journey, security and operating blueprints.
- [x] Run `npm install`, tests and typecheck (81 tests passing, typecheck clean — 2026-12-04).
- [x] Verify Worker build (`wrangler deploy --dry-run`) and local runtime (`wrangler dev`).

## Phase 1 — Product definition and public experience
- [ ] Confirm initial audience, age policy and first pilot program.
- [ ] Approve human educator and safeguarding ownership.
- [ ] Finalize public messaging, program offer and policies.
- [x] Implement responsive public pages: Home, About, Vision & Mission, Pillars, Programs, How it works, FAQ, Contact, Privacy, Terms.
- [ ] Accessibility, metadata and performance QA.
- [ ] User-test the discovery and program evaluation journey.

## Phase 2 — Learner onboarding and pilot operations
- [x] Implement consent gate, data export and account deletion (policy text still needs owner/legal review).
- [x] Integrate Clerk Production (server-side RS256 verification with issuer + authorized-party checks).
- [ ] Implement interest registration and human review.
- [x] Implement program/cohort management.
- [x] Implement learner portal and learning path.
- [x] Implement educator content review and approval queue.
- [x] Implement religious-ruling and safeguarding escalation to humans (deterministic, before any model call).
- [x] Test full learner journey with synthetic data (automated tests + local runtime).

## Phase 3 — Backend and operational foundation
- [x] Domain schema and D1 migrations (`migrations/0001`, `0002`).
- [x] Role-scoped services and server-side authorization (5 roles).
- [x] Audit events and operational dashboard.
- [ ] Add private file handling only when required.
- [ ] Verify backup, restore and retention procedures.
- [ ] Obtain explicit approval before production database changes.

## Phase 4 — Agentic Institution OS
- [x] Prove LangGraph.js compatibility in Cloudflare Workers (`@langchain/langgraph/web` + `nodejs_compat`, verified in `wrangler dev`).
- [ ] Verify graph checkpointing and persistence strategy (current graphs are single-pass; task state persisted in D1).
- [x] Implement ModelProvider contract with deterministic mocked tests.
- [x] Integrate Tavily (owner-supplied key) for the Research agent.
- [ ] Add extraction provider only for a demonstrated workflow.
- [x] Build research brief agent with numbered source attribution.
- [x] Build lazy inactivity reminders and cohort summary agent tool.
- [ ] Evaluate agent quality, cost, security and human correction rate.
- [ ] Consider Python only if a tested capability gap justifies it.

## Phase 5 — Pilot
- [ ] Confirm cohort, facilitator, schedule, learner support and capacity.
- [ ] Complete privacy, consent and safeguarding review.
- [ ] Complete release, backup, rollback and incident checks.
- [ ] Obtain explicit approval for deployment and pilot data.
- [ ] Run a small human-supervised cohort.
- [ ] Review learning outcomes, trust, safety, workload and cost.

## Phase 6 — Sustainable growth
- [ ] Refine program based on evidence.
- [ ] Test transparent revenue/scholarship model.
- [ ] Develop qualified educator and community partnerships.
- [ ] Expand programs only when quality and support capacity allow.
- [ ] Evaluate whether the operational OS can serve partner institutions.

## Release discipline
No paid service, provider credit, actor, subscription, top-up or domain purchase without explicit approval. No production deployment, DNS modification, production secret change or production data migration without explicit approval. Mocks and documentation do not count as live integrations.
