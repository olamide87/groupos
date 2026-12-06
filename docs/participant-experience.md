# Mobile participant experience (UX-002)

The `/invite` experience reuses UX-001 primitives and scoped composition styles.
It does not change API, schema, dependencies, notifications or organizer workflows.
No participant account is required. Nothing sends a message or executes a recommendation.

## Invitation and authorized overview

The welcome screen contains generic branding and instructions only. Acceptance is
an explicit button action; loading, prefetch and React effects never consume a link.
The token is read from the fragment, immediately removed from the address bar and
kept only in component memory. No token is rendered, logged or stored in browser
storage. Reloading before acceptance loses it; reopen the original unused link.
An uncertain exchange offers **Check participant access**, a read-only session check.
It does not automatically retry a single-use invitation exchange. Generic unavailable
feedback does not distinguish expiry, consumption, revocation or unknown tokens.

Only an authorized response reveals the title, description, own participant greeting,
location, event status and time range. Missing location/date have explicit placeholders.
Event times use the returned event time zone, visibly named. Poll date windows and
history timestamps use the browser's local time and are labeled accordingly. No imagery,
organizer identity, counts or other unavailable data is invented.

## RSVP

YES (Count me in), MAYBE (Maybe) and NO (Can't make it) are native required radios.
A new participant has no selected response; a save requires an explicit selection.
Returning participants see the actual saved response. Selected changes have an
unsaved label and never autosubmit. Saved response and mutation feedback remain
separate from a pending selection. Changing a choice clears stale save feedback.
History is retained in a native disclosure, including the existing first-100-entry
limit and notice. Server `canRespond` controls editing; finalized outings are read-only,
and cancelled/draft/expired/revoked access is rejected by the existing authorization API.

## Polls

Each poll has its own card, fieldset, versioned save and feedback. Budget/activity
use native single-choice radios. Organizer labels are preserved; currency formatting
uses the actual amount and currency. An exactly matching formatted-amount label is
not repeated; no per-person units are invented.

Date polls use native checkboxes plus **None of these dates work for me**. Selecting
none clears dates; selecting any date clears none. An untouched empty selection is
not valid for submission. Explicit none sends `optionIds: []`, never a synthetic ID.
A saved empty ballot is restored only when its version is greater than zero and it
has no option IDs. Legacy nonempty selections with version zero remain recognized.
Saved availability, saved unavailability and unsaved edits are distinguished. Every
poll saves independently; existing 20-poll pagination, deadlines and `canVote` apply.

## Request lifecycle

The shared participant editor owns exactly one pending intent per RSVP/poll:

| State | Behavior |
| --- | --- |
| Loading | Controls disabled; no submission of old state |
| Ready/unsaved | Explicit save creates a fresh UUID and captures the exact payload/version |
| Saving | Immediate ref guard suppresses duplicate submissions; controls disabled |
| Unknown outcome | Network/5xx failure preserves the exact payload and ID; retry only that intent before editing |
| Confirmed | Successful HTTP response clears pending mutation; read authoritative saved state |
| Confirmed, read failed | Say the save succeeded and refresh failed; refresh retries GET only, with editing unavailable |
| Conflict | Discard rejected pending request, reload authoritative state and require deliberate resubmission; no automatic POST |
| Authorization unavailable | Clear the entire private event view and prevent further submissions |

Changing choices cannot discard an unresolved request: those controls are disabled
until the identical request is reconciled. Global outing refresh and poll pagination
are disabled while relevant requests are loading/saving/unresolved. Polls remain
independent, so a different poll may still save. Refresh/pagination remove previous
poll controls before loading and keep them unavailable after failures. Component
lifetime and generation guards ignore delayed responses after unmount or supersession.
A successful write followed by unreadable JSON cannot become an uncertain write:
the editor uses the successful status and then reads authoritative state.

Browser reload loses in-memory pending requests and retrieves current server state.
There is no promise of offline persistence or exactly-once execution. Server checks,
request ledgers, expected versions and shared event locks remain authoritative. A
previously authorized operation may commit before a racing revocation; UI cannot
cancel a server transaction. Session invalidation is discovered on the next request,
not pushed to an idle tab. Refreshing after ambiguous invitation acceptance can
recover a cookie that arrived even if the response body was lost.

## Accessibility and verification

Composition styles are scoped in `apps/web/app/invite/participant.css`; global tokens
are unchanged. Native radios, checkboxes, fieldsets, legends, forms and disclosure
preserve keyboard behavior. Status text supplements color. Shared Feedback retains
mounted polite/assertive regions with stable roles; no focus is moved by feedback.
Labels provide 44px choice hit areas, visible focus and wrapping; reduced motion
comes from UX-001. Actual screen-reader speech, real-device Safari/Firefox, native
browser-menu zoom and formal WCAG acceptance remain unverified.

Browser tests use synthetic, persisted fixtures in a disposable PostgreSQL database.
New fixture organizers are seeded with hashed passwords and use real login/API
requests; existing tests retain signup coverage. Interception is limited to deliberate
network failure, delay and error-response scenarios, not simulated persistence.
Database assertions establish history, request-ID replay and empty-ballot integrity.
Before/after screenshots are local ignored artifacts in `.local/ux002/`. The baseline
has no explicit-none control; its corresponding capture shows the previous unchecked
state. Full-page captures show the named state in context, with no bearer links or
credentials. Test services use 3001/4101, separate from the unchanged GOS-009 demo.

Implementation is locally verified and final local review passed. No remote CI, integration,
deployment or production readiness is claimed. GOS-013/014 and formal MVP gates stay open.


## Executed local evidence (2026-12-05)

Node 22.23.5/npm 10.9.8: clean install, dependency graph, zero-vulnerability audit,
Prisma validation/generation, fresh and populated migration upgrade, repeat deployment,
empty drift, API TypeScript and frontend production build passed. Tests: 33 API unit,
103 PostgreSQL integration and 26 Chromium (162 total), zero failures/skips in final
runs. The original 16 browser tests are preserved with updated native-control selectors.
Ten additional browser tests include controlled transport failures/delays; these are
reported as browser tests, not additional backend integration-test counts.

An intermediate delayed-response assertion timed out waiting for network completion.
The final test delays a real GET response at the page fetch boundary, expires access,
releases and observes delivery, waits for rendering, and verifies private state stays
cleared. All 26 browser tests then passed. Visual refinements and the final copy change
were rebuilt and retested. Before/after evidence for all requested states is linked
from `.local/ux002/review.html`; screenshots were inspected. The seven specified
widths and CSS zoom passed, without global overflow clipping. The separate demo was
not migrated or reseeded. These results describe pre-publication local verification;
remote CI and independent review remain separate gates.

Final review confirmed that the current invitation route reads event identity once
per page lifetime; it has no in-place event switch. Navigation/reload establishes a
new page lifetime, and editor unmount guards discard late responses. The editor is
not a general-purpose store for changing event identities in a mounted component.
Unresolved intent is protected during the available in-page refresh/pagination
actions, but is not persisted across unmount, navigation or reload.
The earlier network-completion timeout's underlying Playwright cause was not
established; the replacement tests application delivery explicitly, without claiming
that network completion alone proves React received or applied a response.
