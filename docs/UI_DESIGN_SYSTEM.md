# UI Design System — Initial Direction

**Status:** Design specification; no approved production design tokens or complete UI kit yet.

## Design intent
An editorial, welcoming digital learning environment: trustworthy and calm, contemporary without looking like a generic AI dashboard.

## Layout
- Mobile-first responsive layouts.
- Comfortable reading width for lessons and long-form content.
- Clear page hierarchy and consistent spacing.
- Use cards only when they group meaningful information.
- Keep primary actions obvious and secondary actions quiet.
- Avoid dense admin tables on mobile; provide responsive alternatives.

## Typography
- Choose a highly readable sans-serif for interface and body text.
- Optional display face for selected headings only.
- Support Indonesian diacritics and Arabic text where curriculum requires it.
- Verify Arabic shaping, line height and right-to-left presentation before publishing Arabic passages.
- Avoid tiny text and excessive all-caps.

## Color
Create semantic tokens after visual exploration:
- Brand primary
- Brand secondary
- Text primary / secondary
- Surface / elevated surface
- Border
- Success / warning / danger / info
- Focus ring

Meet WCAG contrast targets. Do not use color alone to convey state.

## Components
- Header / responsive navigation
- Footer and policy links
- Buttons (primary, secondary, quiet, destructive)
- Form fields with labels, help and errors
- Program cards and program detail header
- Pillar cards
- Lesson content layout
- Progress indicator with text equivalent
- Schedule item
- Alert / status banner
- Modal / confirmation
- Human-help contact panel
- Admin table and filters
- Empty, loading, offline and error states

## Interaction states
Every interactive component needs default, hover, focus-visible, active, disabled, loading, success and error behavior as relevant. Destructive actions require clear confirmation and authorization.

## Content and motion
- Plain-language labels and helpful errors.
- No manipulative countdowns, guilt messages or streak penalties.
- Respect reduced-motion preference.
- Avoid autoplay audio/video.
- Provide captions/transcripts for learning media.

## Design QA
Review at narrow mobile, tablet and desktop widths; keyboard only; screen reader basics; contrast; zoom; slow network; long Indonesian text; Arabic passages if present. Record issues and fixes before release.
