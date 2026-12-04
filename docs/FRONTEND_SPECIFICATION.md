# Frontend Specification

## Initial frontend posture
Keep the existing Cloudflare Worker TypeScript foundation. Select a frontend framework only when it improves maintainability and has been verified against the deployment model. Do not add a large framework solely for fashion or speculative future scale.

## Route groups
- Public: `/`, `/about`, `/learning`, `/programs`, `/programs/:slug`, `/faq`, `/contact`, `/privacy`, `/community-guidelines`.
- Learner: `/learn`, `/learn/path`, `/learn/lessons/:id`, `/learn/practice/:id`, `/learn/schedule`, `/learn/help`, `/learn/settings`.
- Educator: `/educator`, `/educator/cohorts/:id`, `/educator/reviews`, `/educator/content`.
- Admin: `/admin`, `/admin/programs`, `/admin/cohorts`, `/admin/users`, `/admin/operations`, `/admin/audit`.
- API routes are documented separately; route existence does not imply authorization.

## Frontend requirements
- Server-side authorization is authoritative; hiding a button is not access control.
- Validate all user input on the server as well as client.
- No secrets or provider keys in browser bundles.
- Use progressive enhancement for public information pages.
- Provide loading, empty, error, offline and retry states.
- Avoid sending learner personal data to analytics tools by default.
- Use secure session handling and CSRF protections appropriate to the chosen auth design.
- Keep public content cacheable only when it contains no private data.
- Ensure learner-specific responses are not shared-cacheable.

## Performance
- Optimize for mobile and slower connections.
- Lazy-load noncritical media.
- Compress and size images appropriately.
- Avoid large client bundles and unnecessary third-party scripts.
- Define performance budgets after baseline measurements.

## Frontend verification
- Unit tests for reusable components and validation.
- Browser tests for public and role-specific journeys.
- Keyboard and accessibility checks.
- Responsive visual checks.
- Security tests for unauthorized route access and cache leakage.
