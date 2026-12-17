# Organizer workspace (UX-003)

UX-003 preserves the manually implemented four-section workspace and existing API
contracts. It is locally verified and awaiting engineering commit review,
not integrated or deployed, and not completed release acceptance.

## Navigation and metrics

Opening an event defaults to Overview. Native navigation buttons expose their
selected state with aria-pressed. People manages invitations and response history;
Decisions manages polls; Action Center contains deterministic insights and separately
labeled recommendation review. Section changes focus the destination heading.
Inactive sections unmount, rather than retaining hidden invitation secrets.

Overview and People use server-returned event-wide RSVP counts, including revoked
participants where the API includes them. Poll participation uses the results API's
eligible denominator and unique respondents. Option vote totals are not respondent
counts. Participant/poll/history pages remain bounded; missing reads are not zeros.

## Operations and recovery

The API client synchronously serializes organizer mutations. Each dirty form owns
a draft token; saving is rejected while another mounted form has unfinished edits.
Discarding one form clears only its own draft. Forms additionally
guard duplicate submit events with refs. Unfinished edits register a synchronous
navigation lock; saving or explicit discard releases it. Internal event/section
navigation, refresh and pagination cannot silently replace those edits. Fields are
disabled during submission. Session expiry clears private UI even while locked.

Successful HTTP receipts are checked at runtime inside the guarded operation.
Event receipts require valid display fields and matching event identities. Invitation
receipts require complete metadata, matching reissue participant identity and a
same-origin fragment-only invitation URL with the existing 64-character
hexadecimal token contract. Poll and recommendation receipts also
validate their resource identities and required fields. Valid empty logout/revoke
receipts remain supported. Invalid JSON or structurally invalid successful JSON
retains a confirmed-success recovery lock, never a network-uncertain label.
Valid receipts proceed to normal authoritative refresh. Ordinary 4xx
rejections retain entered values. Version conflicts require reconciliation. Network
failures, 5xx responses and unreadable successful receipts retain a recovery lock
after the network request ends. No mutation is automatically retried. The recovery
control validates authoritative reads before releasing the lock. Known events use
a direct event read (including the creation Location header); known polls use
their results endpoint. Unknown event creation scans at most 200 events, new polls
at most three 20-item pages, and recommendation decisions follow cursor history
for at most ten 100-item pages. Missing targets, malformed data, repeated cursors
and exhausted bounds keep the lock. Invitation metadata has an unpageable
100-record API bound: an unknown issuance with a full page, or a known target
outside that window, remains locked. No first-page match is assumed. Failed reads
leave the lock intact. Successful recovery explicitly discards local edits and
reloads the dashboard for review before another operation. It cannot retrieve a
lost invitation secret. Inspect participants before deliberately issuing another
link; reissue replaces earlier links and needs its usual confirmation.

This is in-memory protection, not offline persistence or exactly-once execution.
External navigation/reload can lose edits and recovery state. A GET is a current
snapshot, not proof that a disconnected server operation cannot later commit.
Pagination reads are not one transactional snapshot. Exhausted recovery bounds
require investigation rather than a blind retry; no backend idempotency or lookup
contract has been added. Server version checks, authorization and generation
leases remain authoritative.

Session checks and observed current-session 401 responses advance a client epoch.
Responses check that epoch before side effects and again after reading the body.
Obsolete success/401 responses cannot restore private data or expire newer state.
Operation tokens replace a shared decrementing counter, so an old completion
cannot release a newer operation. Logout success and component teardown also
invalidate pending work. These are client-state guarantees: they do not cancel
server-side work or fence browser processing of Set-Cookie headers across tabs.
This does not change server authorization or CSRF.
If the outcome is still ambiguous after inspection, do not repeat issuance or
creation blindly. Cross-tab and external participant activity require refresh.

## Invitations and poll results

People refreshes independently from the event shell, retaining a newly returned
link only when current metadata confirms it is still usable. Failed metadata reads,
observed acceptance/revocation/expiration, cancellation, section/event exit, document
hiding and session expiry clear it. The display timer is bounded by both two minutes
and token expiry. A late issuance response cannot restore a secret after document
hiding. The generated invitation URL intentionally contains its fragment token,
but it is not added to dashboard navigation URLs, browser storage, screenshots
or logs. Copying it uses the organizer clipboard explicitly.
Metadata remains limited to the latest 100 invitations; absent metadata is unknown.

Poll result reads use request generations and unmount cleanup. Management actions
require authoritative results and use their poll version/status/options. DATE empty
ballots, multiple selections, budgets and UTC millisecond inputs retain their API
semantics. Equivalent authored budget labels avoid redundant formatted amounts.

## Action Center and accessibility

R01-R08, evidence and severity are unchanged. Review buttons navigate to People or
Decisions and focus their heading. Recommendation provenance, bounded history,
generation availability, stale-evidence restrictions and versioned decisions remain.
Approval records a decision only; no message or autonomous action is executed.
The deterministic local-test provider remains explicitly labeled as not live AI.

Responsive composition uses UX-001 tokens and native controls. Existing stable
Feedback regions are retained. Synthetic screenshots and verification evidence
belong under ignored `.local/ux003/`. Screen-reader speech, physical devices,
native browser-menu zoom, formal WCAG acceptance and production gates remain open.


## Verification design

The 26 existing Chromium cases remain, with organizer navigation/label selectors
adapted to the four destinations. The original eleven workspace cases add real persistence
assertions for duplicate submissions, ambiguous and unreadable receipts, failed
reconciliation, expired authorization, secret cleanup, superseded result reads,
metrics, focus, unfinished edits and responsive long content.

New workspace fixtures seed synthetic expiring sessions with hash-only database
storage and HTTP-only cookies, inside the disposable test database. This isolates
workspace cases from the shared 30-login IP budget without changing that security
policy or the existing login/signup assertions. All workspace operations still use
real API authorization and CSRF checks. Time-limit and document-hide cases use
Playwright's clock and a synthetic visibility event, not physical-device validation.
A successful but unreadable receipt, including a body-stream failure after successful
HTTP headers, is labeled confirmed success. A transport failure before HTTP
acceptance is known remains uncertain. Neither case retries the mutation automatically.


## Independent review corrections

The mounted-draft regression reproduced a real loss: saving event edits while a
participant form was dirty saved the event and remounted People, losing the name.
Draft ownership now rejects that save without a request, preserves both forms,
and allows saving after the other form is explicitly discarded.

Seven additional Chromium regressions preserve all original 173 tests and exercise:
invalid successful creation/edit receipts with real persistence; missing invitation
fields, mismatched reissue participant IDs and unsafe link origins; malformed
reconciliation reads; obsolete success/401/logout responses and operation tokens;
older recommendation history, bounded event scanning and truncated invitations;
mounted-draft isolation; and a broken response body after successful HTTP headers.
The epoch/pagination cases load the actual client
source as an isolated browser module with controlled fetch ordering. They are not
claims of server-side idempotency or end-to-end network cancellation.

Screenshots cover all four workspace destinations at 320, 375, 390, 430, 768, 1024
and 1440 pixels, plus empty, loading, failed-read and invalid-receipt recovery states.
The ignored local gallery is `.local/ux003/review.html`. A 200% CSS scaling check
is included; it is not native browser-menu zoom or screen-reader speech testing.


## Final local evidence (2026-12-09)

Node 22.23.5/npm 10.9.8: clean installation, dependency graph, audit (zero
vulnerabilities), Prisma validate/generate, API TypeScript, fresh/upgrade/repeat
migrations, empty schema drift and production frontend build all exited 0.
33 API + 103 PostgreSQL + 44 Chromium = **180 passing tests**, zero failures or
skips. The complete Chromium suite ran without filtering or retries. All seven
review regressions passed; the existing 173 tests remain. Disposable databases
and owned test services were cleaned up. Logs: `.local/ux003-dec09-0.log` through
`ux003-dec09-9.log`. The gallery contains 53 synthetic screenshots, including the
confirmed-success recovery state. UX-003 PR CI and integration remain pending.
