# ADABAYA

**Digital Pesantren** · **Berilmu. Beradab. Berdaya.** · a MELLERBY initiative

ADABAYA is a digital-first, **nonformal** Islamic learning institution run by a one-person founder supported by AI agents and qualified human collaborators. It does **not** claim formal pesantren status or accreditation.

This repository contains the working platform: public website, authenticated learner experience, educator/reviewer workspace, administration console, and an **Agentic Institution OS** built on LangGraph.js and Cloudflare Workers AI.

## Status (2026-12-04)

| Area | Status |
|---|---|
| Public website (10 pages + contact form) | DONE AND VERIFIED (tests + local Worker runtime) |
| Clerk authentication, server-side session verification | IMPLEMENTED; crypto verification verified with tests. Real browser sign-in requires the app on `adabaya.biz.id` (see owner actions) |
| Application RBAC (5 roles, D1-backed) | DONE AND VERIFIED |
| D1 schema + migrations | DONE AND VERIFIED (local); applied to production D1 on deploy |
| Workers AI ModelProvider | DONE AND VERIFIED — real inference via `wrangler dev` binding |
| LangGraph.js agent workflows | DONE AND VERIFIED in Workers runtime (6 agents) |
| Human approval & escalation | DONE AND VERIFIED |
| Consent, data export, account deletion | DONE AND VERIFIED (policy text needs owner/legal review) |
| Custom domain `adabaya.biz.id` → Worker | BLOCKED BY OWNER ACTION |

## Architecture

- **Runtime:** one Cloudflare Worker (`src/index.ts`) using Hono, static assets from `public/` via the Workers Assets binding.
- **Auth:** Clerk Production (`clerk.adabaya.biz.id`) on **Clerk Core 3**: the browser loads `@clerk/clerk-js@6` and `@clerk/ui@1` from the Clerk Frontend API and calls `Clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } })` (pinned majors in `src/auth/clerk-versions.json`; Core 2 / `clerk-js@5` is blocked by Clerk and refused at runtime); every API call sends `Authorization: Bearer <session token>`. The Worker verifies the RS256 signature (JWKS via `CLERK_SECRET_KEY` or networkless via `CLERK_JWT_KEY`), issuer, `exp`/`nbf`/`iat`, session-token category and authorized party (`azp`). Tokens are never just decoded. Cookie auth is not accepted on the API (no CSRF surface).
- **Authorization:** roles live in D1 (`users.role`). Role claims from the browser/token are ignored. Permissions are checked in every handler (`src/auth/rbac.ts`).
- **Data:** Cloudflare D1 (`migrations/`). No KV, no R2 yet (not needed).
- **AI:** `ModelProvider` interface (`src/ai/provider.ts`) with a `WorkersAIProvider` using the native `AI` binding. Primary `@cf/aisingapore/gemma-sea-lion-v4-27b-it`, fallback `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (both Workers AI). Input/output validation, timeouts, daily global and per-user caps stored in D1, safe logging. **No fallback to any paid external provider.**
- **Agents:** LangGraph.js (`@langchain/langgraph/web`, requires `nodejs_compat`). Graph: `guard → (escalate | gather tools → generate → policy)`.

### Model selection evidence (tested on this account, 2026-12-04)

| Model | Indonesian quality | Valid JSON | Latency |
|---|---|---|---|
| `@cf/aisingapore/gemma-sea-lion-v4-27b-it` | Best (SEA-language tuned) | Yes (fenced) | ~2.5 s |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | Good, terser | Yes | ~9.6 s |
| `@cf/google/gemma-4-26b-a4b-it` | — | Empty content within token budget (reasoning) | ~8 s |
| `@cf/openai/gpt-oss-20b` | — | Empty content within token budget (reasoning) | ~2.3 s |

## Agentic Institution OS

| Agent | Who can use it | Tools (read-scoped by the caller's permissions) | Output policy |
|---|---|---|---|
| Learner Support | all roles | own progress, catalogue, lesson context | direct; religious-ruling and safeguarding topics are escalated to humans **before** any model call |
| Learning Operations | educator, admin | own cohorts (aggregate), catalogue | direct |
| Content Operations | educator, admin | lesson context | saved as `in_review` material + reviewer approval; never visible to learners until approved |
| Research | educator, reviewer, operator, admin | Tavily web search (daily cap) | direct, numbered source attribution |
| Institution Operations | operator, admin | real operational counts | direct |
| Growth & Outreach | operator, admin | catalogue | requires operator/admin approval |

All runs are persisted in `agent_tasks`, audited in `events`, and visible in **Agentic OS** / **Monitor operasional**.

## Routes

Public pages: `/`, `/tentang`, `/visi-misi`, `/pilar`, `/program`, `/program/:slug`, `/cara-kerja`, `/faq`, `/kontak` (GET/POST), `/privasi`, `/ketentuan`, `/robots.txt`, `/sitemap.xml`.

App (client-rendered, data from authorized API): `/app`, `/app/programs`, `/app/learn`, `/app/lesson/:id`, `/app/assistant`, `/app/notifications`, `/app/account`, `/app/workspace`, `/app/cohorts`, `/app/approvals`, `/app/agents`, `/app/admin`, `/app/admin/users`, `/app/admin/programs`, `/app/admin/cohorts`, `/app/admin/contact`.

API (all under `/api`):

- Public: `GET /health`, `GET /pillars`, `GET /programs`, `GET /programs/:slug`
- Learner: `GET /me`, `POST /me/consent`, `GET /me/export`, `DELETE /me`, `GET /dashboard`, `POST /enrollments`, `GET /lessons/:id`, `POST /progress`, `GET /notifications`, `POST /notifications/read`
- Agents: `GET /agents`, `POST /agents/:id/run`, `GET /agent-tasks[?scope=all]`
- Workspace: `GET /catalog/lessons`, `GET /workspace/materials`, `POST /materials`, `GET /workspace/cohorts`
- Approvals: `GET /approvals`, `POST /approvals/:id/decide`
- Admin: `GET /admin/overview`, `GET|PATCH /admin/users[/:id]`, `GET|POST|PATCH /admin/programs[/:id]`, `POST /admin/lessons`, `GET|POST /admin/cohorts`, `POST /admin/cohorts/:id/members`, `GET /admin/contact`, `POST /admin/contact/:id/handled`

## Data model (D1)

`users`, `programs`, `learning_paths`, `lessons`, `materials`, `cohorts`, `enrollments`, `progress`, `content_reviews`, `agent_tasks`, `approvals`, `notifications`, `events` (audit), `usage_counters` (AI caps / rate limits), `contact_messages`. Seed: 3 programs, 6 paths, 12 lessons (structure only — no religious material is seeded; all materials go through review).

## Roles

`learner`, `educator`, `reviewer`, `operator`, `administrator`. New users are learners. The first administrator is bootstrapped from `BOOTSTRAP_ADMIN_EMAILS` (only for a **verified** Clerk email); afterwards admins assign roles in **Pengguna & peran**. The last active administrator cannot be removed.

## Development

```bash
npm install
cp .dev.vars.example .dev.vars        # use a Clerk DEVELOPMENT instance locally
npm run db:migrate:local
npm run dev                            # wrangler dev on :3000
npm test                               # vitest (88 tests, mocked AI, real migrations, real RS256)
npm run typecheck
npm run build                          # wrangler deploy --dry-run --outdir dist
```

Note: the `AI` binding always calls Cloudflare remotely, even in `wrangler dev`. Unit tests never call real providers.

## Deployment (Cloudflare Workers, owner's account)

```bash
npm run db:migrate:prod
npx wrangler deploy
echo "$CLERK_SECRET_KEY" | npx wrangler secret put CLERK_SECRET_KEY
echo "$TAVILY_API_KEY"  | npx wrangler secret put TAVILY_API_KEY
echo "founder@example.com" | npx wrangler secret put BOOTSTRAP_ADMIN_EMAILS
```

Secrets are never committed. Custom domain binding is an owner action (see the execution report / `docs/ROADMAP.md`).

## Principles

- Human-led religious authority: AI never issues fatwa or rulings; AI drafts are always reviewed.
- Safeguarding: sensitive messages go to accountable humans.
- Privacy by default: minimal data, export and deletion built in.
- Rp0-first: free tiers only; no paid services without explicit approval.

## Documentation

See [`docs/`](docs/) — product blueprint, architecture, security, and the evidence-based [roadmap](docs/ROADMAP.md).
