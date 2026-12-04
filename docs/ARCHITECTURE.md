# ADABAYA — Initial Architecture

## Architecture posture

Build a small, secure digital institution foundation before introducing autonomous agents. Keep the public website, learner experience, operational data, and agent capabilities separated by explicit boundaries.

## Proposed stack

- **Application runtime:** Cloudflare Workers.
- **Web delivery:** Cloudflare Workers static assets / Pages-compatible deployment path, selected after the first runnable slice is verified.
- **Operational database:** Cloudflare D1.
- **Private learning artifacts:** Cloudflare R2, only when file workflows are needed.
- **Agent orchestration:** LangGraph as the orchestration candidate; integrate only after runtime compatibility and operational requirements are verified.
- **Model/tool integration:** LangChain components where useful; do not introduce a second competing agent loop.
- **Development:** TypeScript-first Worker foundation; keep provider integrations behind interfaces.

This is a proposed baseline, not a claim that any Cloudflare resource is provisioned or deployed.

## Trust boundaries

1. Public visitor: can read public program information only.
2. Applicant/learner: can access only their own submitted information and authorized learning resources.
3. Educator/reviewer: can review assigned content and assigned cohort records.
4. Administrator: can manage program operations with least-privilege access.
5. Agent runtime: receives narrowly scoped tools and only the minimum data needed for a task.

## Data principles

- Collect minimum data; document why each field is needed.
- Separate public program content from private learner records.
- Require explicit consent before collecting registration information.
- Never place secrets or personal learner data in source control.
- Add retention, correction, deletion, and incident-handling policies before onboarding real learners.
- Log sensitive administrative actions without logging credentials or unnecessary personal data.

## Agent governance

Agents may draft, classify, remind, summarize, and coordinate routine workflows. Human approval is required for:
- Publishing religious curriculum or authoritative religious guidance.
- Safeguarding, complaints, discipline, or crisis situations.
- High-impact learner status decisions.
- External communications that make institutional commitments.
- Destructive or production data operations.

## Delivery gates

- Local tests and type checks before merge.
- No paid provider or actor unless explicitly approved.
- No production deployment, production secrets, or production database migration without explicit approval.
- Distinguish mocks, local implementations, sandbox integrations, and live production integrations in all status reports.


## Agent runtime and provider integration

The implementation direction is TypeScript-first with LangGraph.js as the initial orchestration candidate, subject to a Cloudflare Workers compatibility and persistence proof of concept. Python remains an optional isolated service only when a concrete dependency or capability justifies a second runtime. External services such as Tavily and Firecrawl must be accessed through provider adapters; keys remain Worker secrets and provider calls are disabled until explicitly configured and approved. See [Agent Runtime & Provider Integrations](AGENT_RUNTIME_AND_PROVIDER_INTEGRATIONS.md) for the detailed decision, routing, security, cost and verification plan.
