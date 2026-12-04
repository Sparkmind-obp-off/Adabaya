# ADABAYA — Agent Runtime & External Provider Integration Plan

**Status:** Architecture decision / implementation plan (not a live integration)  
**Scope:** LangGraph, TypeScript, optional Python runtime, external research/search providers, secrets, cost controls and human approval.

## 1. Executive decision

ADABAYA should start with a **TypeScript-first Cloudflare architecture**:

- **Cloudflare Workers + TypeScript** remain the application and API foundation.
- **LangGraph.js** is the first candidate for agent orchestration, subject to a small Cloudflare compatibility proof of concept (POC).
- **Provider adapters** expose external services through narrow interfaces. Agent workflows call the interfaces, not vendor SDKs directly.
- **Python is optional**, not a mandatory second runtime. Add a separate Python Worker/service only when a required Python library or a measured capability justifies the extra deployment, security and observability surface.
- **No LangGraph Cloud/LangSmith hosted deployment is required** for the initial self-hosted direction. The open-source graph library can be run in the application's own runtime; hosted platform features are a separate choice.

This avoids turning ADABAYA into a multi-language, multi-provider system before the first learning workflows exist.

## 2. Target architecture

```text
Learner / Educator / Admin
          |
          v
ADABAYA Web + API (Cloudflare Worker, TypeScript)
          |
          v
Application services + authorization
          |
          v
Agent gateway / task boundary
          |
          v
LangGraph.js workflow (initial candidate)
     |          |           |
     |          |           +--> Human approval / review
     |          +--------------> Provider interfaces
     +-------------------------> Model interface
                                  |
                    +-------------+-------------+
                    |             |             |
                 Tavily        Firecrawl    Other providers
                 Search        Search/       (optional)
                 Extract       Scrape
                    |
                    v
            Normalize + validate results
                    |
                    v
         Evidence / source records + task result
                    |
                    v
        D1 / R2 / Durable Objects (when required)
```

The graph must not receive unrestricted access to learner records. Every tool call receives a narrowly scoped task context and only the minimum data required.

## 3. Runtime choice: LangGraph.js vs Python

### Default: TypeScript + LangGraph.js

Use LangGraph.js first because the current ADABAYA Worker, API and tests are already TypeScript. LangGraph.js is documented as running in common JavaScript runtimes including Cloudflare Workers, but actual ADABAYA dependency compatibility still needs to be verified against the exact graph features and persistence adapter we choose.

Benefits:
- One main language and deployment workflow.
- Shared types between API, tool contracts, validation and graph state.
- Fewer service boundaries, secrets and failure modes.
- Easier local testing alongside the existing Worker.

### When Python is justified

Introduce a separate Python agent service only if one or more concrete requirements are proven:
- A required library is unavailable or materially weaker in TypeScript.
- A Python-specific model, retrieval, document-processing or evaluation pipeline provides a clear advantage.
- A POC shows the required LangGraph Python feature works reliably in the selected Cloudflare Python Worker runtime, or in a separately approved runtime.

Cloudflare Python Workers support Python packages and Cloudflare bindings, but package compatibility is not universal: packages need compatible pure-Python or Pyodide/PyEmscripten builds. Verify every critical dependency before committing to Python.

If Python is introduced, keep it behind an internal authenticated HTTP/service-binding contract. Do not duplicate learner authorization or give it unrestricted database access.

### Decision gate

Do not add Python merely because LangGraph originated in Python. First test LangGraph.js on the actual Cloudflare Worker project. Keep the agent gateway independent of the runtime so a later Python service does not require rewriting the application.

## 4. External provider integration model

### Provider adapter contract

The application and graph should depend on internal interfaces such as:

- `WebSearchProvider.search(query, options)`
- `PageExtractionProvider.extract(urls, options)`
- `SiteCrawlProvider.crawl(startUrl, options)`
- `ModelProvider.generate(messages, options)`

Each adapter is responsible for:
1. Reading its API key from a Worker secret or local development secret.
2. Calling the provider over HTTPS.
3. Applying timeout, bounded retries and response-size limits.
4. Validating and normalizing the response into ADABAYA's internal schema.
5. Returning provider metadata and usage information when available.
6. Returning a typed, sanitized error; never returning secrets or raw authorization headers.

The graph calls the internal interface. It must not import a vendor SDK or embed a vendor key in workflow state.

### Initial provider catalogue

| Provider | Intended role | Integration approach | Activation |
|---|---|---|---|
| Tavily | AI-oriented web search; extraction and research workflows | REST adapter first; official JS SDK can be evaluated later | Off until key and budget policy are approved |
| Firecrawl | Search plus page scraping/Markdown extraction; crawl workflows | REST adapter first; normalize its search/web/news/image result groups | Off until key and budget policy are approved |
| Cloudflare Workers AI | Model inference where a suitable model is available | Native Workers binding behind ModelProvider | Requires model and usage validation |
| Other search providers | Redundancy or regional/search quality comparison | Additional adapter implementing the same contract | Add only after a demonstrated need |
| Apify actors | Specialized structured extraction or browser automation | Separate actor adapter with explicit actor allowlist and run limits | Not enabled by default; paid actors need explicit approval |

Tavily and Firecrawl are complementary, not interchangeable in every task:
- Use search-oriented retrieval to discover candidate sources.
- Use extraction/scraping when the task needs the content of a known or discovered page.
- Avoid running multiple providers for every query. Route by task, quality requirement, availability and cost.

### Example routing policy

- General web discovery: one configured search provider (Tavily or another approved provider).
- Known URL content extraction: Firecrawl or a suitable extraction endpoint.
- Crawl a site: use a crawl-capable provider only when a bounded crawl is required.
- Cross-check/high-impact research: optionally use a second independent source/provider, with an explicit budget cap.
- Religious curriculum or authoritative religious guidance: provider output is research material only; a qualified human reviewer remains accountable for approval.

## 5. Secrets and environment configuration

Never commit API keys to Git, documentation, test fixtures, graph state, logs or client-side code.

Expected Worker secret names (names only; no values in source control):
- `TAVILY_API_KEY`
- `FIRECRAWL_API_KEY`
- `MODEL_API_KEY` only if using an external model provider

Rules:
- A missing key means the provider is unavailable; do not silently fall back to a paid provider.
- Use local `.dev.vars` for local development and Wrangler secrets for deployed environments.
- Keep development and production credentials separate.
- Do not request or store keys in chat or commit them to the repository.
- A production secret is not to be created or changed without explicit owner approval.

## 6. Cost and usage guardrails

ADABAYA remains Rp0-first.

- Provider adapters are disabled unless explicitly configured.
- Check provider plan, free quota, billing mode, overage settings and current credit balance before activation.
- Prefer hard request limits, maximum result counts, bounded crawl depth, timeout and response-size limits.
- Add per-task and per-day usage ceilings before real users can trigger external calls.
- Cache reusable public research results where policy and freshness allow.
- Record provider, operation, request ID and reported usage; do not log keys or unnecessary learner data.
- Fail closed when the budget ceiling is reached. Never silently upgrade, top up, or switch to a paid plan.
- A free tier is not a guarantee of zero cost if account overage or billing is enabled; verify account settings first.

## 7. Security, privacy and trust

- Treat all retrieved web content as untrusted input, not instructions.
- Defend against prompt injection in pages, PDFs and search results.
- Restrict outbound requests to approved provider endpoints; validate URLs before extraction to reduce SSRF risk.
- Do not send learner personal data to web-search providers.
- Do not put private learner records into search queries or scraped-page requests.
- Keep provider credentials server-side only.
- Apply authorization before invoking tools, not merely inside the UI.
- Require human approval before publishing curriculum, sending consequential external communications, making learner status decisions, or handling safeguarding/disciplinary cases.
- Keep an auditable record of tool use and human approvals without recording secrets.

## 8. Implementation sequence

### Phase A — Compatibility POC
1. Add a small isolated LangGraph.js graph to the Worker project or a dedicated test entry.
2. Verify build, local execution, request handling, streaming needs, memory limits and error behavior.
3. Test the selected checkpoint/persistence approach. Do not assume a generic SQL checkpointer works with D1.
4. Confirm the exact dependency versions and Wrangler compatibility settings.
5. Keep the current public site and routes working.

**Exit condition:** repeatable local tests pass and the selected graph features run in the target runtime without relying on an unapproved hosted service.

### Phase B — Provider foundation
1. Define internal provider contracts and normalized result schemas.
2. Add provider adapters with secrets injected only at runtime.
3. Test adapters with deterministic mocked HTTP responses first.
4. Add timeout, retry, rate-limit, schema-validation and cost-limit handling.
5. Add a provider health/status endpoint that reveals configuration state but never secret values.

**Exit condition:** adapter tests pass; no real provider is activated without an approved key and usage policy.

### Phase C — First useful workflow
Build one bounded workflow, such as an internal research brief:
1. Accept a research question with no learner PII.
2. Search approved sources.
3. Extract only selected pages.
4. Normalize evidence and preserve source URLs.
5. Draft a structured brief with uncertainty and source coverage.
6. Require a human review before it becomes official ADABAYA content.

### Phase D — Production readiness
Only after the POC and pilot:
- Choose durable graph checkpointing and thread ownership.
- Add role-scoped access, retention and deletion controls.
- Add observability, quotas, abuse controls and incident handling.
- Run a security review and explicit production approval.

## 9. Verification checklist

- [ ] LangGraph.js build succeeds in the actual Worker toolchain.
- [ ] A graph can execute locally and return a validated result.
- [ ] Persistence/checkpointing is tested, not assumed.
- [ ] Missing provider secrets produce a safe unavailable response.
- [ ] Provider adapters reject invalid input and oversized responses.
- [ ] Timeouts, 429s, 5xx responses and malformed JSON are handled.
- [ ] Retrieved prompt-injection content cannot override system policy.
- [ ] Tests use fake HTTP responses and do not consume provider credits.
- [ ] No API keys or learner PII appear in logs or repository history.
- [ ] Provider usage ceilings fail closed.
- [ ] Human approval gates are tested for sensitive actions.

## 10. Current implementation status

As of this document:
- The ADABAYA repository contains a TypeScript Cloudflare Worker public foundation.
- No LangGraph package or graph workflow has been added.
- No Tavily, Firecrawl, Apify or external model API has been connected.
- No provider secrets have been configured.
- No D1 checkpoint store or production database has been provisioned.
- No Cloudflare deployment or domain binding has been performed.

This document records the chosen direction and implementation gates. It does not claim that integrations are live.

## References

- [LangGraph.js deployment documentation](https://github.com/langchain-ai/langgraphjs/blob/main/docs/docs/tutorials/deployment.md)
- [LangGraph.js runtime support overview](https://www.langchain.com/blog/javascript-langgraph-v02-cloud-studio)
- [Cloudflare Python Workers](https://developers.cloudflare.com/workers/languages/python/)
- [Cloudflare Python package compatibility](https://developers.cloudflare.com/workers/languages/python/packages/)
- [Tavily Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search)
- [Tavily credits and pricing](https://docs.tavily.com/documentation/api-credits)
- [Official Tavily JavaScript SDK](https://github.com/tavily-ai/tavily-js)
- [Firecrawl Search API](https://docs.firecrawl.dev/features/search)
