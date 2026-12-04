# Backend & Data Architecture

## Proposed Cloudflare foundation
- Workers: API and application runtime.
- D1: relational operational data when schema and privacy rules are approved.
- R2: private learning files only when required; use signed/authorized access patterns.
- Durable Objects: consider for coordination, rate limiting or stateful realtime needs only when justified.
- Queues / Workflows: evaluate for asynchronous tasks and durable orchestration; do not add before a real workflow requires them.
- TypeScript: shared domain types, validation and service contracts.

No resource is provisioned by this document.

## Domain modules
1. Identity and access.
2. Programs and curriculum metadata.
3. Cohorts and enrollment.
4. Learning content and review.
5. Lessons, activities and submissions.
6. Progress and feedback.
7. Messaging and notifications.
8. Support and safeguarding cases.
9. Agent tasks and approvals.
10. Provider registry and usage.
11. Audit and governance.

Keep modules separated by service boundaries and ownership; avoid one giant Worker handler containing all business logic.

## Initial data entities
- User: internal ID, auth subject, status, timestamps.
- RoleAssignment: user, role, scope, granted by, timestamps.
- Program: title, description, outcomes, audience, status, facilitator, schedule.
- Cohort: program, start/end, capacity, status.
- Enrollment: learner, cohort, state, consent reference, reviewed by.
- ConsentRecord: purpose, policy version, choice, timestamp, withdrawal.
- LearningUnit: program, title, sequence, status, reviewer.
- Lesson: learning unit, content reference, publication status.
- Activity: lesson, instructions, expected evidence.
- Submission: learner, activity, private artifact reference, status.
- Feedback: submission, educator, feedback, timestamp.
- ProgressEvent: learner, activity, event type, timestamp.
- SupportCase: category, priority, owner, state, restricted notes.
- AgentTask: task type, requester, scoped input reference, status, output reference.
- Approval: task/action, approver, decision, reason, timestamp.
- ProviderUsage: provider, operation, count/usage, time window, cost metadata where available.
- AuditEvent: actor, action, target, timestamp, outcome, correlation ID.

Do not store unnecessary sensitive profile fields. Define retention and deletion rules for every personal-data entity before real enrollment.

## Authorization model
Use role-based access plus resource scope:
- Learner: own profile, enrollment, learning resources and own submissions only.
- Educator: assigned cohorts and assigned content only.
- Reviewer: assigned review queue only.
- Support role: only cases assigned to them; highly restricted notes.
- Administrator: operational privileges with explicit audit and least privilege.
- Agent: service identity with narrow tool permissions, task scope and expiration.

Deny by default. Every backend endpoint checks identity, role and resource ownership. Never trust client-provided role or learner ID.

## API conventions
- Version APIs when public contracts need to evolve.
- Validate schemas at ingress and egress.
- Return consistent error envelope with safe message, stable code and correlation ID.
- Apply pagination and bounded query limits.
- Rate-limit public registration and sensitive endpoints.
- Use idempotency for retries on enrollment and external side effects.
- Avoid returning internal database rows wholesale.

## Initial endpoint candidates
- `GET /api/health`
- `GET /api/pillars`
- `GET /api/programs`
- `GET /api/programs/:slug`
- `POST /api/interests`
- `GET /api/me`
- `GET /api/learner/path`
- `GET /api/learner/lessons/:id`
- `POST /api/learner/submissions`
- `GET /api/educator/reviews`
- `POST /api/educator/reviews/:id/decision`
- `GET /api/admin/operations`

These are design candidates, not existing endpoints. Auth, validation, consent and authorization must precede learner-facing endpoints.

## Data lifecycle
Map collection purpose → legal basis/consent where applicable → access → retention → correction → deletion → backup expiry. Establish incident response and breach handling before processing real learner records.
