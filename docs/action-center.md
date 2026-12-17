# Action Center (UX-004)

UX-004 is a local presentation change over the existing owner-authorized coordination
and recommendation APIs. It adds no backend behavior, schema, production dependency,
live provider, messaging or execution. Verification evidence is recorded below when
complete; implementation is not integration or deployment.

## Priorities and evidence

`action-center-model.ts` maps R01-R08 to organizer-friendly titles and next steps.
Original reasons, evidence, action destinations and backend severity are retained.
R07 warnings group by event, with one separately labeled poll and ballot indicator
per issue. Summary counts distinguish priority groups, high-priority groups and
underlying issues. Outstanding ballots are never summed into a unique person count.
Groups sort by severity and their first original insight key; items use the same
severity/key ordering as the backend. Unknown rules retain their title and action.

Participation indicators apply only to known poll rules R04-R08 with valid safe
integer counts and a poll identity. Exact responded/eligible/outstanding counts are
shown alongside percentages truncated to one decimal and labeled rounded down.
This avoids rounding 69/99 up to the 70% rule threshold. Progress describes ballot
submission, not common availability or affordability. Missing ballots are not
unavailability; budget preferences do not establish affordability.

Native evidence disclosures retain option selection counts, threshold, affected
participants, rule labels and explicitly labeled UTC deadlines/event timestamps.
Evaluation time is labeled as the last successful evaluation. Actions retain their
original People/Decisions destinations and destination-heading focus behavior.

## Read lifecycle and recommendation review

Coordination reads validate identity, required fields, counts, actions and timestamps
before rendering. Malformed reads fail visibly instead of looking like an empty
result. State is scoped to event/revision, cleared at refresh, and fenced on effect
cleanup. Empty, loading and failed states remain distinct; a failed read exposes no
previous actionable cards.

Recommendation reads also validate identities, versions, status, provenance,
evidence and bounded pagination receipts. A cursor belongs to its event/revision;
an unavailable older page offers a return to newest without exposing stale cards.
Each request is fenced, and existing synchronous mutation guards, runtime mutation
receipts, version checks and server evidence revalidation are unchanged. Pagination
is not a transactional snapshot. External participant changes require a refresh;
server validation remains authoritative at approval.

Cards distinguish awaiting review, approved and dismissed decisions. Evidence and
provider/model provenance are in a native disclosure. Deterministic local-test
output remains labeled as not live AI. Message previews are explicitly unsent.
Disabled/unavailable providers cannot generate, stale evidence cannot be approved,
and approval only records an organizer decision. Nothing sends or executes.

## Tests and accessibility

From the repository root:

```sh
npm ci --no-audit --no-fund
npm ls --all
npm audit
npm run db:validate -w @groupos/api
npm run db:generate -w @groupos/api
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
npm run test -w @groupos/api
npm run test:db -w @groupos/api
npm run test:model -w @groupos/web
npm run build -w @groupos/web
npm run test:e2e -w @groupos/web
```

Use the documented loopback `TEST_DATABASE_URL` control database (`groupos_test`).
Runners create/drop their own disposable databases, apply migrations and check drift.
For an existing demo on 3000/4100, set `GROUPOS_TEST_WEB_PORT=3001`,
`GROUPOS_TEST_API_PORT=4101` and build with
`GROUPOS_API_ORIGIN=http://127.0.0.1:4101`. No recovery worker or real provider runs.

The Node built-in model runner uses the existing tsx tool, with a new `test:model`
script and CI step. Playwright already discovers only `*.spec.ts`; model `.test.ts`
files are excluded. No dependency or lockfile change is required.

Scoped styles reuse shared tokens and native focus treatment, with 44px actions,
mobile full-width buttons, a full-width primary mobile summary, wrapping content,
native progress and details/summary controls. Existing feedback announcement regions
are retained. Browser checks cover keyboard disclosure/focus and seven viewport
widths; these do not establish screen-reader speech, physical-device testing, native
browser zoom or full WCAG compliance. Broader UX-006 acceptance remains open.

## Review evidence and remaining gates

Synthetic visual artifacts belong in ignored `.local/ux004/review.html`. Archived
UX-003 screenshots at all seven widths are the before references; new captures use
UX-004 synthetic fixtures and are not pixel-identical data comparisons.

GOS-013 operational topology, firewall/throttling, real recovery provider idempotency,
scheduler monitoring and retention remain unverified. Real AI integration,
GOS-014 staging/release acceptance and formal MVP criteria remain outstanding.

## Review corrections and regression inventory

The resumed files contained twelve model tests and the coordination layout, but
no Action Center-specific CSS or recommendation redesign. Review corrected:

- Whole-number participation rounding near the backend threshold.
- R07 presentation-group keys moving warnings after later rules at equal severity.
- Structurally unchecked successful reads being treated as usable UI data.
- Event/revision changes briefly retaining a previous result before effect cleanup.
- A failed older recommendation page removing its route back to newest history.
- Summary labels spilling outside tiles at 200% CSS scaling; adaptive columns now
  avoid both clipping and excessive word fragmentation.

The original twelve model cases remain, with the rounding expectation corrected
for the intentional truncation policy. Three additional cases cover thresholds,
original-key group ordering and malformed evaluation rejection. Six new browser
cases cover grouped summaries/evidence/keyboard destinations; invalid/failed/empty
reads; delayed results after refresh; provider availability and stale long-content
cards; malformed older-page recovery; and single generation with provenance and
real persisted decision-only approval. The original 44 Chromium cases remain;
three status-text assertions now use human-readable labels while their database
status assertions remain unchanged.

## Local results reviewed 2026-12-13

Node 22.23.5 and npm 10.9.8 passed clean installation, dependency graph validation,
audit (zero reported vulnerabilities), Prisma validation and generation, fresh and
populated migration paths, repeat deployment, empty drift, both TypeScript checks
and the production build. All 201 tests passed with zero failures and skips.
The totals include 33 API, 103 PostgreSQL, 15 model and 50 Chromium tests.
The final browser log records cleanup of the disposable database and test servers.

The ignored gallery contains seven archived baseline images, seven current states
at each of 320, 375, 390, 430, 768, 1024 and 1440 pixels, and one 200% CSS scaling
capture. Visual inspection found summary text clipping at enlarged scale. Adaptive
columns resolved it and the final browser run checks individual tile widths.
Existing workspace navigation labels can still wrap within words at that scale.
Final logs are in .local/ux004-build-final.log and .local/ux004-chromium-complete.log.
Remote CI for UX-004 awaits publication.
