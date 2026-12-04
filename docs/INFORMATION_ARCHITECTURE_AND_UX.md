# Information Architecture & UX Specification

## UX principles
Mobile-first, accessible, calm, transparent, low-bandwidth aware and designed around learning tasks. Learner progress is private. Avoid dark patterns and unnecessary data collection.

## Public information architecture
- Home
- About ADABAYA
- Learning framework (Adab, Ilmu, Amal, Daya)
- Programs
  - Program detail
  - Schedule and expectations
  - Facilitators
- How learning works
- FAQ
- Contact / interest registration
- Privacy notice
- Community guidelines
- Terms and safeguarding / complaints information

## Learner portal
- Overview / next step
- My learning path
- Lessons and resources
- Assignments / practice
- Reflection journal
- Schedule and announcements
- Progress (private to learner and authorized staff)
- Help / contact a human
- Account and privacy settings

## Educator workspace
- Assigned cohorts
- Learner roster (minimum necessary data)
- Learning content drafts and review queue
- Lesson/session planner
- Assignment and feedback queue
- Attendance/participation only when justified
- Escalations and support handoff
- Cohort progress summaries

## Operations console
- Programs and cohorts
- Applications / enrollment review
- Roles and permissions
- Content publication approvals
- Support queue and safeguarding escalation
- Provider and agent task status
- Audit log
- Operational metrics and configuration

## Navigation rules
- Public navigation must never expose portal routes or learner records.
- Learner navigation should foreground the next meaningful learning action.
- Educator navigation should foreground assigned work and pending reviews.
- Admin navigation should separate routine operations from high-risk actions.
- Human help must be reachable without navigating through an AI agent.

## Core screen requirements
### Landing page
- Explain what ADABAYA is, who it serves, learning pillars, how it works and current status.
- Show program only when a real program has an approved facilitator and schedule.
- Provide transparent nonformal status and contact path.

### Program detail
- Outcomes, intended audience, prerequisites, duration, weekly effort, schedule/time zone, delivery method, facilitator, fees/free status, refund/cancellation and support.
- Clear distinction between learning content and formal qualification.

### Registration
- Explain why each field is required.
- Separate essential enrollment data from optional profile information.
- Show privacy notice and consent purpose before submit.
- Confirm receipt and next step; never imply enrollment is accepted until reviewed.

### Learner home
- One clear next step.
- Current program and schedule.
- Recent feedback and pending practice.
- Human contact route.
- No public score, streak pressure or comparison leaderboard.

## Accessibility baseline
- Semantic HTML and logical heading order.
- Keyboard-operable controls and visible focus.
- Labels and useful validation messages.
- WCAG 2.2 AA target for contrast and interaction where practical.
- Respect reduced-motion settings.
- Images have meaningful alt text; decorative images have empty alt.
- Avoid color-only meaning and tiny touch targets.

## UX research before scaling
Test with representative adults and, if minors are considered, a separate safeguarding-led research process with guardian consent. Observe task completion, comprehension, accessibility barriers and trust. Do not collect sensitive personal stories for usability research unless essential and properly consented.
