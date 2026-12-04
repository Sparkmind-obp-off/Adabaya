# Security, Privacy & Safeguarding Baseline

## Scope
This is a product security baseline, not legal advice or a completed compliance assessment. Obtain qualified local review before collecting real learner data, especially if minors may participate.

## Data minimization
For each field document: purpose, necessity, access roles, storage, retention, deletion and whether it is sensitive. Do not collect sensitive religious, health, family or identity details by default.

## Consent and transparency
- Explain controller/operator identity and contact.
- Explain purposes and data categories in plain language.
- Separate essential processing from optional communications.
- Record policy version and consent choices.
- Provide correction, withdrawal and deletion request channels where applicable.
- If minors participate, establish age eligibility, guardian consent and safeguarding procedures before registration.

## Access and authentication
- Deny by default.
- Server-side authorization on every private endpoint.
- Strong admin authentication and least privilege.
- Separate development and production credentials.
- Secure session cookies and CSRF defenses appropriate to the auth approach.
- Rate-limit login, registration and sensitive actions.
- Audit privilege changes and sensitive reads/writes where justified.

## Secrets and providers
- Store keys in Worker secrets, never source control or browser code.
- Keep provider allowlists and per-task quotas.
- Do not send learner PII to web search, scraping or model providers unless specifically justified, legally reviewed and explicitly approved.
- Fail closed when keys, quota or approval are missing.
- Sanitize logs and provider errors.

## Safeguarding
Before recruiting learners, publish:
- Named human safeguarding contact and backup.
- How to report concerns privately.
- Expected response times and escalation.
- Boundaries for private communication between staff and learners.
- Procedures for minors if minors are admitted.
- Emergency guidance appropriate to the actual operating context.

AI must never be the sole handler of distress, abuse, exploitation, self-harm risk, threats, harassment or safeguarding reports. Route to designated humans and established local emergency/support procedures.

## Security controls
- Input validation and output encoding.
- Content Security Policy and security headers.
- SSRF protection and outbound provider allowlists.
- Prompt-injection defenses for retrieved content.
- File type, size and malware controls for uploads.
- Encryption in transit and platform-supported encryption at rest.
- Backups and tested restore procedure before production data.
- Dependency review and vulnerability response.
- Incident logging and breach response.

## Retention and deletion
Set retention by data class and purpose. Ensure deletion includes derived records and backups according to a documented schedule. Avoid indefinite storage of chat logs, support notes or learner submissions.

## Release gates
No real learner enrollment until privacy notice, consent, role access, safeguarding ownership, incident process and data lifecycle have been reviewed and tested.
