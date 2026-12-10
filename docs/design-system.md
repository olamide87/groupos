# GroupOS shared design system (UX-001)

UX-003 composes these primitives into the [organizer workspace](organizer-workspace.md).
Native pressed-state navigation buttons and focused destination headings avoid an
incomplete ARIA tab pattern. Attendance and poll progress include numeric labels;
section-specific cards and message previews use existing tokens and scoped styles.
This local work does not establish formal accessibility or release acceptance.

Less chasing. More doing. Use calm, legible surfaces and explicit actions; preserve
existing workflow order and security boundaries. UX-001 is a foundation, not the
participant/organizer redesigns planned in UX-002/003. No framework, font download,
dependency, API, database or provider change is introduced.

## Tokens

`apps/web/app/design-system.css` is imported once by the root layout. Native controls
and compatibility classes share these tokens; dashboard CSS contains composition.

| Group | Tokens / values |
| --- | --- |
| Brand | primary #115E59; hover #0D4844; ink #142D2A; canvas #F5F7F5; white surface; warm accent #E5B66D |
| Text and borders | muted #526661; decorative line #D4E0DE; control border #758780 |
| Success | #14532D on #EAF5EC |
| Warning | #744D0A on #FFF4DE |
| Error | #9B2525 on #FFF0EE |
| Information | #234F79 on #EDF4FC |
| Type | system sans-serif; body 1rem; small .875rem; lead 1.25rem; fluid headings; body line height 1.6 |
| Spacing | .25, .5, .75, 1, 1.5, 2, 3, 4rem |
| Shape | .5rem control radius, 1rem cards, pill badges; 1px borders; subtle 2px/8px card shadow |
| Focus | 3px primary outline, 3px white separation; forced-colors uses Highlight |
| Motion | 120ms ease-out color transition; reduced-motion removes transitions/animation and smooth scroll |
| Layout | wide 74rem, reading 44rem, compact 32rem; tablet 48rem, desktop reference 64rem |

Media-query values must be literal: CSS custom properties do not work in media
conditions. The breakpoint tokens are documented reference values, not runtime
media-query inputs. Start with narrow layouts; introduce columns only when content
fits. Wrap navigation and actions; use min-width:0 and overflow-wrap for user text.
Do not hide horizontal overflow to mask broken layouts or use fixed control heights.

Measured WCAG relative-luminance ratios: ink/white 14.60:1; muted/canvas 5.68:1;
white/primary 7.58:1; ink/accent 7.82:1; success 8.14:1; warning 6.85:1;
error 7.06:1; information 7.68:1. Control border/white is 3.79:1.
Warm accent is decorative or uses dark ink, never white body text. Decorative card
borders are not control boundaries. Disabled controls retain native disabled
semantics and are exempt from active-control contrast requirements.

## Typed primitives

Import from `apps/web/app/components/ui.tsx`. These are small native React wrappers,
not a second state-management or authorization layer.

- `Button`: primary, secondary (default), destructive; native disabled, handlers and
  attributes. Defaults to type=button; set type=submit explicitly inside forms.
- `Field`: native input with associated label; optional hint/error, generated stable
  ID, composed aria-describedby and aria-invalid. Use native labels/selects/textarea
  for other field types; they receive identical shared styling.
- `Card`: semantic section, supports aria-label/labelledby; do not create an unnamed
  landmark merely for decoration. `.panel` remains available on forms/articles.
- `Badge`: neutral/success/warning/error/info tones, always use text as well as color.
- `Heading`: h1/h2/h3; choose level by document hierarchy, not visual size.
- `Feedback`: two stable, initially empty announcement regions: polite status and
  assertive alert. Content is populated after mounting; only one region contains
  the visible message. Roles and priorities never switch. Account and participant
  surfaces use typed `FeedbackState` outcomes: errors, confirmed successes,
  informational instructions/loading, and recoverable conflict warnings. Clearing
  state empties both regions. Generic authentication/recovery text stays unchanged.
  Supply human-readable text, never server traces. DOM tests verify semantics and
  focus preservation; actual screen-reader speech has not been verified.
- `Container`: main landmark, wide/reading/compact; use id=content with AppHeader.
- `Navigation`: native nav with required accessible label and wrapping actions.
- `AppHeader`: brand/home link, optional navigation, skip link to focusable main.

```tsx
<AppHeader />
<Container id="content" size="compact">
  <Heading>Account</Heading>
  <form onSubmit={submit}>
    <Field label="Email" name="email" type="email" autoComplete="email" required />
    <Button variant="primary" type="submit" disabled={busy}>Save</Button>
  </form>
  <Feedback>{message}</Feedback>
</Container>
```

Place form inputs and submit buttons inside the actual form. Loading and empty
states compose Feedback or Card/Heading without moving focus unexpectedly. The
existing dashboard uses these shared styles while retaining its current layout.
Account and participant surfaces adopt the typed controls. Never replace a link
with a button for navigation, or a button with a clickable div.

## Accessibility and security requirements

Primary buttons, fields and navigation targets are at least 44x44 CSS pixels.
Checkboxes/radios retain native semantics with a labelled hit area at least 44px
high. Keep visible focus, logical DOM tab order, explicit labels and native required
validation. Do not communicate state solely with color. Keep password-manager
and autocomplete support. No third-party assets or tracking are loaded.

Invitation views must show no event data before acceptance/authorization. Tokens
remain fragment-only and are removed from the address bar by the existing code.
No screenshot may contain credentials or invitation links. Empty date ballots stay
distinct from missing responses. All request IDs, version checks, stale-response
clearing, provenance, recommendation decisions and server authorization remain
unchanged. Styles never enable a disabled action or change consent.

## Verification and migration guidance

Browser regressions exercise home, account, event dashboard, pre-accept invitation
and authenticated participant views at 320, 375, 390, 430, 768, 1024 and 1440px.
They measure overflow, clipped controls and labelled choice hit areas; test keyboard
skip/focus order, password descriptions, live announcements, reduced motion, token
contrast, actual primary-link colors and 200% CSS zoom layout scaling. Existing
end-to-end assertions remain unchanged. CSS zoom is not a claim of native browser
menu zoom or assistive-technology certification; real-device Safari/Firefox, screen
reader speech, native browser zoom and broader WCAG audit remain UX-006 gates.

Before/after screenshots use only disposable synthetic fixtures and are kept in
ignored `.local/ux001/`, with desktop 1440px and mobile 390px variants for all five
surfaces. Review screenshots alongside assertions; passing measurements alone do
not establish visual quality. Never commit tokens, screenshots with private data,
logs, build output or the generated Next declarations.

For future pages, import the primitives/tokens, preserve route and form contracts,
and migrate one surface at a time. Keep page composition separate from tokens.
Avoid adding global overrides for a single page. Extend semantic tokens only with
measured contrast and focused regression coverage. UX-002 through UX-007 require
separate implementation review. Real AI and all production acceptance gates stay
open; no deployment or production readiness is implied by this design foundation.


## Executed evidence (2026-12-02)

On Node 22.23.5/npm 10.9.8, the full verification passed: clean install, dependency
graph, zero-vulnerability audit, Prisma validation/generation, migrations, repeat
deployment, empty schema drift, API typecheck and web production build. Tests:
33 API unit + 103 database integration + 15 Chromium = 151 passing, no failures or
skips. The final build/browser rerun includes screenshot-discovered spacing fixes
and explicit regression assertions. All seven specified widths passed on the five
representative surfaces, including 44px targets and no horizontal clipping.

Screenshots: `.local/ux001/review.html` links all ten before and ten after captures
(390px/1440px) plus the 200% layout-scaling capture. These contain synthetic data
only; invitation tokens and credentials are not shown. Timestamps/date fixtures
vary between baseline and final runs. Tests confirm no event details before
acceptance, preserve explicit empty ballots, and retain all recommendation safety
assertions. The separate GOS-009 demo remained unchanged. This is local verification;
commit review, future PR CI and production acceptance remain separate gates.


## Semantic feedback verification (2026-12-03)

The correction passed 33 API, 103 database and 16 Chromium tests (152 total),
plus clean install, audit (zero vulnerabilities), graph, Prisma, migrations/drift,
TypeScript and production build. The additional browser test checks stable
announcement nodes, clearing, generic recovery success and keyboard focus retention.
Existing responsive coverage now also asserts informational invitation instructions
and successful RSVP/vote tones while retaining privacy and empty-ballot checks.
Screenshots `after-dashboard-1440/390`, `after-participant-1440/390`, `after-home-390`
and `after-authentication-error-1440/390` in `.local/ux001/` were refreshed and
visually inspected. No speech, real-device or formal accessibility certification
is implied. PR #14 awaits final-head CI, independent review and integration.


## Participant composition (UX-002, local implementation)

UX-001 integrated via PR #14 at `ea5a583aff7e1ad597f207da6424220964fcbb50`;
post-merge CI 47279024566 passed all 19 steps and 152 tests. Historical pending
integration statements above describe the earlier review stage.

The [participant experience](participant-experience.md) composes the existing
primitives/tokens with scoped `invite/participant.css`. Native required RSVP radios,
independent poll cards, an explicit none-available checkbox and a native history
disclosure retain their HTML semantics. Saved and unsaved state is expressed in
text, not only color. Shared Feedback announcement channels are unchanged.
No global token, backend, schema or dependency change is introduced. UX-002 remains
locally verified; final local review passed and remote CI/independent review remain pending. No deployment is implied.


UX-002 verification completed 2026-12-05: 33 API + 103 database + 26 Chromium =
162 passing tests. All seven viewport widths, 44px targets, keyboard selection,
long text, visible focus, feedback and 200% CSS layout scaling passed. Synthetic
before/after review gallery: `.local/ux002/review.html`. Native poll legends remain
accessible but are visually hidden to avoid repeating each card heading. No global
styles/tokens changed. Screen-reader speech and formal accessibility acceptance
remain separate unverified gates.
