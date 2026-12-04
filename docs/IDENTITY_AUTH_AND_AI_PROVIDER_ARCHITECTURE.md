# ADABAYA — Identity, Authentication & AI Provider Architecture

**Status:** Architecture decision and implementation specification  
**Decision:** Clerk is the identity provider; Cloudflare Workers AI is the initial LLM inference provider; Cloudflare Workers is the application backend.  
**Implementation status:** Not yet integrated, configured, or deployed.

## 1. Executive decision

ADABAYA will use separate, purpose-built services for identity and model inference:

| Concern | Selected component | Responsibility |
|---|---|---|
| User identity and authentication | Clerk | Sign-up, sign-in, sessions, identity, account lifecycle |
| Application backend | Cloudflare Workers + TypeScript | API, authorization, business rules, rate limits, orchestration gateway |
| Initial LLM inference | Cloudflare Workers AI | Model inference through the Workers AI binding |
| Agent orchestration | LangGraph.js (candidate) | Stateful, bounded workflows after Workers compatibility is proven |
| Operational data | Cloudflare D1 | Application records, roles, enrollments, task metadata |
| Private files | Cloudflare R2 (when needed) | Private learning artifacts and generated files |

Clerk is **not** an LLM provider. Workers AI is **not** an identity provider. Neither service replaces the application authorization layer.

## 2. Architecture

~~~text
Learner / Educator / Admin
          |
          v
ADABAYA Web UI + Clerk SDK
          |
          | Clerk session token
          v
Cloudflare Worker API (TypeScript)
          |
          +--> Verify Clerk session token
          |
          +--> Resolve ADABAYA role + resource permissions
          |
          +--> Apply quotas, consent, safety and policy checks
          |
          v
ADABAYA AI Gateway / Application Service
          |
          +--> LangGraph.js workflow (after compatibility POC)
          |          |
          |          +--> Human review / approval gates
          |
          v
ModelProvider interface
          |
          v
Cloudflare Workers AI binding (env.AI.run)
          |
          v
Validated response + usage metadata
          |
          v
Worker API response to authorized user
~~~

The browser must never call Workers AI with privileged credentials or access private learner data directly. AI calls go through the Worker so that identity, role, consent, rate limits, safety rules and usage ceilings are enforced server-side.

## 3. Clerk: authentication and identity

### 3.1 What Clerk owns

- Registration and sign-in flows.
- Password, email verification and supported social sign-in methods.
- Session lifecycle and signed session tokens.
- Stable Clerk user ID (user_...).
- Account management and identity-related operations.

### 3.2 What ADABAYA still owns

Clerk authentication does not automatically authorize access to ADABAYA learning resources. ADABAYA must maintain its own application role and domain permissions, for example:

- learner
- educator
- reviewer
- operator
- admin

Map the Clerk user ID to an internal ADABAYA user record. Enforce role and resource-level access in the Worker on every protected operation. Do not trust role values supplied by the browser. Use Clerk metadata only for carefully scoped identity claims; keep authoritative application permissions in the server-controlled data layer.

### 3.3 Backend verification

Use the Clerk JavaScript Backend SDK ( @clerk/backend ) in the Worker to authenticate incoming requests. Prefer authenticateRequest() where its request and runtime requirements fit. Verify the expected issuer/origin and authorized parties; reject missing, expired, malformed or invalid tokens with HTTP 401. Then perform ADABAYA authorization separately and return HTTP 403 for authenticated users who lack permission.

For same-origin requests, Clerk's session cookie can accompany the request. For cross-origin API requests, send the session token as a Bearer token using the Clerk client SDK's token retrieval method. Keep frontend and API origins explicit and configure CORS narrowly if separate origins are used.

Do not implement JWT verification by merely decoding the token. Signature, issuer, expiry and authorized-party validation are required. Cache public signing keys safely if using networkless verification; never cache or expose secret keys in browser code.

### 3.4 Production vs development

Use separate Clerk instances and credentials:

- Development instance for local development and test users.
- Production instance for the public ADABAYA domain and real users.

Production activation checklist:
1. Confirm the correct Clerk application belongs to ADABAYA.
2. Create or select the production instance.
3. Configure the production authentication methods.
4. Configure the production frontend/API domains and allowed origins.
5. Configure redirect URLs and OAuth callback URLs as required.
6. Store production Clerk secrets in Cloudflare Worker secrets, never Git.
7. Verify sign-up, sign-in, sign-out, session renewal and protected API access on the production domain.
8. Confirm account security, privacy notice, consent and account deletion workflows before onboarding real learners.

**Current Clerk workspace inspection:** The connected workspace returned one application named **Rnnerhos.1**, with development and production instances. It is not named ADABAYA, so this specification does not assume it is the correct application. Do not connect it to ADABAYA or change its configuration until the owner confirms that it is intentionally shared with this project. No ADABAYA-specific Clerk application was identified in that workspace listing.

### 3.5 Clerk MCP vs Clerk SDK

The Clerk MCP connector is an administrative integration for inspecting and managing Clerk applications/configuration from the assistant workflow. It is useful for setup and operations, but it is **not a runtime dependency** of the ADABAYA application.

The running application uses Clerk's supported frontend SDK and @clerk/backend for server-side authentication. ADABAYA must continue to authenticate users if the assistant's Clerk MCP connector is unavailable.

## 4. Cloudflare Workers AI: initial model provider

### 4.1 Why this is the initial choice

Workers AI is the first model provider to evaluate because ADABAYA already targets Cloudflare Workers. The native Workers AI binding avoids putting a separate model-provider API key in the application for the direct binding path and keeps inference behind the Worker boundary.

This is a cost-conscious starting point, not a promise that all inference is permanently free. Model availability, account entitlements, free allowances, rate limits and any billable usage must be checked in the actual Cloudflare account before production activation.

### 4.2 Binding

The intended Wrangler binding is:

~~~toml
[ai]
binding = "AI"
~~~

The Worker accesses the binding through env.AI and invokes the selected model with env.AI.run(modelName, input). Use the model catalog and test the selected model against ADABAYA's actual Indonesian-language tasks, output format, latency, context size and safety requirements before locking a model ID.

Do not hard-code a model choice across the application. Put model selection behind an internal ModelProvider adapter so a model can be changed without rewriting learning workflows.

### 4.3 Model selection policy

No specific model is locked in this document. Select one only after checking:

- Current availability in Workers AI model catalog.
- Indonesian language quality and Islamic educational terminology handling.
- Instruction following and structured JSON output reliability.
- Context window and output limits.
- Latency and rate limits.
- Usage pricing, free allowance and account billing/overage settings.
- Safety behavior and suitability for the intended learning task.

Run a small evaluation set using non-sensitive sample prompts. Do not send real learner personal data to model inference during the initial proof of concept.

### 4.4 AI request lifecycle

1. Authenticate the request with Clerk.
2. Authorize the user and the requested action in ADABAYA.
3. Check consent and data classification.
4. Apply per-user and global request quotas, input/output limits and timeout.
5. Build a minimal prompt without unnecessary personal data.
6. Invoke the selected model through ModelProvider.
7. Validate and sanitize the response.
8. Record safe operational metadata (model, operation, latency, usage if returned, outcome) without logging secrets or unnecessary personal data.
9. Return the result with clear AI-generated labeling where appropriate.
10. Require human review before AI output becomes official religious curriculum, authoritative religious advice or a consequential learner decision.

If the model is unavailable, quota is exhausted or the configured usage ceiling is reached, fail closed with a clear unavailable response. Do not silently switch to a paid external provider.

## 5. LangGraph.js integration boundary

LangGraph.js remains the first orchestration candidate, not a prerequisite for the first authenticated AI endpoint.

- Keep the model call behind ModelProvider.
- Keep identity and authorization outside graph state.
- Pass only a narrow task context to a graph.
- Never give a graph unrestricted access to all learner records.
- Require human approval for publishing religious content, safeguarding cases, disciplinary matters and high-impact learner status decisions.
- Prove the graph and persistence adapter work in the actual Cloudflare Worker toolchain before making them foundational.
- Do not assume D1 is compatible with a generic LangGraph checkpointer without a tested adapter.

The first implementation slice should be a single authenticated, bounded model-inference endpoint with deterministic tests. Add graph orchestration only after the endpoint and model adapter are verified.

## 6. Suggested environment contract

Names only; values must be supplied through the appropriate secret/configuration mechanism.

| Variable / binding | Purpose | Where |
|---|---|---|
| CLERK_PUBLISHABLE_KEY | Public Clerk frontend identifier | Frontend build/runtime config |
| CLERK_SECRET_KEY | Clerk Backend SDK credential, if required by selected verification flow | Worker secret |
| CLERK_JWT_KEY | Optional Clerk JWT public key for supported networkless verification | Worker secret/config as documented |
| AI | Workers AI binding | Wrangler binding |
| APP_ORIGIN | Expected ADABAYA frontend origin | Worker environment variable |
| API_ORIGIN | Expected API origin if separate | Worker environment variable |

Use the minimum Clerk credential set required by the selected SDK verification approach. Do not create or paste secrets into source files, documentation, chat, test fixtures or browser code. Keep development and production values separate.

## 7. Security and privacy requirements

- Authentication is mandatory for learner-specific and staff-only endpoints.
- Authorization is checked server-side for every protected resource.
- Use least privilege for each role and agent tool.
- Keep AI inference server-side; do not expose privileged bindings or keys.
- Minimize personal data in prompts; do not send learner records unless a documented purpose, consent and policy allow it.
- Treat model output as untrusted content; validate it before rendering or storing.
- Do not allow prompt instructions or model output to override application authorization or safety policy.
- Rate-limit AI endpoints and set hard request/token/output ceilings where supported.
- Avoid logging prompts or full model responses when they may contain personal or sensitive data.
- Provide clear disclosure that AI is assisting, not acting as a qualified religious authority.
- Human experts remain accountable for religious content and sensitive learner matters.

## 8. Implementation sequence

### Step 1 — Clerk identity integration
- Confirm or create the ADABAYA Clerk application and development instance.
- Add the frontend Clerk SDK and protected sign-in/account routes.
- Add server-side request authentication in the Worker.
- Add an internal user mapping and role authorization service.
- Test 401, 403, valid session and revoked/expired session cases.

### Step 2 — Workers AI proof of concept
- Add the AI binding to local Wrangler configuration.
- Select a model after account entitlement and quality checks.
- Add a ModelProvider adapter and a protected test endpoint.
- Add deterministic tests for validation, authorization, quota and provider failure behavior.
- Run a small non-sensitive Indonesian prompt evaluation.

### Step 3 — First bounded AI workflow
- Add a learning-support or internal content-drafting task.
- Label generated content as AI-assisted.
- Require qualified human review before official publication.
- Capture only minimal operational metrics.

### Step 4 — LangGraph.js
- Prove graph execution and checkpointing in Workers.
- Add one narrowly scoped workflow.
- Add durable state only after the storage design is tested.
- Add approval/resume behavior for human review.

### Step 5 — Production readiness
- Confirm the correct ADABAYA Clerk production instance.
- Configure production domain, redirect and OAuth settings.
- Configure production secrets and Workers AI binding.
- Verify account quotas, rate limits, cost/overage settings and alerts.
- Complete privacy, security, safeguarding and end-to-end checks.
- Obtain explicit owner approval before production configuration changes, real learner onboarding or deployment.

## 9. Verification checklist

- [ ] ADABAYA has a confirmed Clerk application and separate development/production instances.
- [ ] Sign-up, sign-in and sign-out work on the intended origins.
- [ ] Worker rejects missing, expired and invalid Clerk sessions.
- [ ] Worker rejects authenticated users without the required ADABAYA role/resource permission.
- [ ] No Clerk secret is exposed to the frontend or committed to Git.
- [ ] Workers AI binding works locally with the selected model.
- [ ] Model quality is evaluated on representative Indonesian prompts.
- [ ] Usage, quota, timeout and provider failure behavior are tested.
- [ ] AI endpoint is rate-limited and does not accept arbitrary model IDs from the browser.
- [ ] No unnecessary learner PII is sent to model inference.
- [ ] Human review gates protect official religious content and high-impact decisions.
- [ ] Production Clerk, production secrets and deployment are explicitly approved and verified.

## 10. Current status and explicit non-claims

At the time this document is added:

- ADABAYA has a TypeScript Cloudflare Worker foundation in GitHub.
- Clerk has not been integrated into the ADABAYA codebase.
- The connected Clerk workspace lists an application named Rnnerhos.1; its relationship to ADABAYA is unconfirmed.
- No ADABAYA production Clerk instance has been confirmed or configured.
- Workers AI has not been bound to the ADABAYA Worker and no model has been selected or invoked.
- LangGraph.js has not been installed or run in this project.
- No production secrets, database, domain configuration or deployment have been created.

This is an implementation specification, not evidence of a live integration.

## References

- [Clerk Backend SDK: authenticateRequest](https://clerk.com/docs/reference/backend/authenticate-request)
- [Clerk Backend SDK overview](https://clerk.com/docs/reference/backend/overview)
- [Clerk session token verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification)
- [Clerk authenticated requests](https://clerk.com/docs/guides/development/making-requests)
- [Cloudflare Workers AI bindings](https://developers.cloudflare.com/workers-ai/configuration/bindings/)
- [Cloudflare Workers AI model catalog and usage](https://developers.cloudflare.com/workers-ai/)
