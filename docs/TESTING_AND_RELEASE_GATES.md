# Testing, Quality & Release Gates

## Testing layers
1. Unit: domain rules, schemas, provider normalization, permission checks.
2. Integration: D1 repositories, auth adapter, provider adapters with fake HTTP.
3. Workflow: LangGraph state transitions, retries, approvals and interruption/resume.
4. End-to-end: discovery, registration, onboarding, lesson, submission, educator review, help.
5. Security: IDOR, role escalation, CSRF, XSS, SSRF, prompt injection, secret leakage, cache isolation.
6. Accessibility: keyboard, focus, labels, contrast, zoom and screen reader basics.
7. Resilience: provider timeout, 429, 5xx, malformed response, duplicate requests, storage failure and agent outage.

## Definition of done
A feature is done only when:
- User outcome and acceptance criteria are met.
- Server-side authorization and validation exist.
- Error, loading, empty and recovery states exist.
- Tests pass in the intended environment.
- Accessibility and privacy implications are reviewed.
- Documentation and operational ownership are updated.
- Actual status is recorded accurately.

## Release stages
- Local: isolated development data, fake providers.
- Preview/staging: non-production credentials and synthetic data.
- Pilot: explicit approval, minimum real data, human supervision and support plan.
- Production: explicit founder approval, backup/restore evidence, secrets review, monitoring and rollback plan.

## No silent deployment
This repository documentation does not authorize deployment, DNS changes, secret creation, production database migrations, paid provider activation or public recruitment.
