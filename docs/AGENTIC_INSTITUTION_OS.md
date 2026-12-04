# ADABAYA — Agentic Institution OS

## Purpose
The Agentic Institution OS reduces repetitive coordination work while keeping educational, religious, safety and institutional accountability with humans.

## Agent operating model
Agents are task-specific software workers, not autonomous institutional authorities. Every agent has a named owner, narrow tools, permitted inputs, output schema, budget, timeout, audit trail and escalation path.

## Initial agent roles

| Agent role | Permitted tasks | Human boundary |
|---|---|---|
| Intake assistant | Explain program, collect minimal interest data, route questions | Cannot accept enrollment or make eligibility decisions |
| Learning operations assistant | Draft schedules, prepare reminders, summarize completion | Human owns cohort decisions and exceptions |
| Research assistant | Search public sources, extract and summarize evidence | Human validates curriculum and religious sources |
| Content preparation assistant | Draft lesson outlines, quizzes and summaries | Qualified educator approves before publication |
| Learner support triage | Categorize ordinary requests and suggest help articles | Complaints, distress, safety and sensitive issues go to humans |
| Progress summarizer | Summarize objective activity data for assigned educator | Cannot diagnose, rank or label learner character |
| Admin assistant | Draft reports and routine operational checklists | No destructive or financial action without approval |

## Workflow lifecycle
Requested → Authorized → Scoped → Executed → Validated → Human review if required → Approved / rejected → Recorded → Closed.

## Tool policy
- Explicit allowlist per agent.
- Read-only by default.
- Write tools require action-specific permission.
- External communication and publication require human approval.
- No unrestricted SQL, shell, browser or arbitrary URL fetch tool for general agents.
- Tools must enforce server-side authorization independently of model instructions.

## Human approval gates
Required for:
- Publishing religious curriculum or authoritative claims.
- Religious interpretation beyond approved, reviewed materials.
- Safeguarding, complaints, crisis, discipline and high-impact learner decisions.
- Enrollment acceptance exceptions.
- External commitments, public posts and bulk messaging.
- Destructive data operations, refunds, payments and production configuration.

## Reliability and safety
- Treat retrieved content as untrusted data; defend against prompt injection.
- Validate tool arguments and outputs.
- Bound execution steps, token budgets, provider calls and wall-clock time.
- Use idempotency and safe retries for side effects.
- Persist task state only after privacy and retention design.
- Provide human fallback and manual operating procedures.
- Never claim an agent action succeeded until the underlying system confirms it.

## Initial workflows to implement
1. Research brief with citations and human approval.
2. Draft cohort reminder for human approval.
3. Learner FAQ response using reviewed institutional content, with human handoff.
4. Educator weekly cohort summary using only assigned, minimum necessary data.

## Agent evaluation
Measure task success, factuality, source quality, unsafe action rate, escalation correctness, cost, latency and human correction rate. A workflow must pass adversarial and failure tests before access to real learner data.
