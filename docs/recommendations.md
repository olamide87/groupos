# Organizer recommendations (GOS-010)

Recommendations are untrusted suggestions, never executable actions. Approval is
an audited organizer decision only. There is no messaging, booking, payment,
invitation reissue, RSVP change, poll mutation or external execution integration.

## Provider boundary

`RECOMMENDATION_PROVIDER=disabled` is the default. `local-test` enables the
explicitly labeled deterministic fixture provider only outside production.
Unknown modes and production local-test configuration fail closed. No live provider
adapter or credentials are included; live-provider integration and validation need
separate owner approval. The browser receives provenance labels, never credentials.
Tests inject the fixture provider without relying on deployment environment values.

The server-only `RecommendationProvider` interface receives a minimized `Context`
and AbortSignal and returns a JSON string. A 20-second deadline aborts the call;
a provider implementation must honor the signal to stop its own resource use.
No database transaction remains open during generation. Unavailable/refused calls
return sanitized errors; typed provider rate limits return 429 and refusals return 503; invalid output is 502 and timeout is 504. No raw provider
exceptions or responses are logged. No automatic provider retry occurs.

Context is capped at 64 KiB. It includes request-scoped evidence/option references,
rule IDs, allowlisted actions, deterministic urgency, counts, necessary dates,
aggregate option counts and typed budget values. It excludes all user-entered
text, event/poll labels, participant identities, contacts and tokens. The full
coordination snapshot is never transmitted. Context fingerprints omit evaluation
time. Server-only per-insight fingerprints include relevant identity membership,
option identity and evidence, but omit evaluation time; therefore unchanged evidence
survives refresh while replaced participants or options invalidate approval.

## Contract and persistence

Output is a JSON array of at most five objects, capped at 20,000 bytes. Each has
`evidenceRefs` (1–8 unique known references), `action`, `summary` (1–300 chars),
`rationale` (1–1,000 chars), and optional `messageDraft` (1–2,000 chars). Unknown
fields, duplicate combinations, unsupported references/actions and action/rule
mismatches fail closed. Text is rendered as plain React text, never HTML, links,
commands or tool calls. Structural grounding cannot prove the truth of arbitrary
model prose: organizer review remains mandatory.

Actions: R01/R03 REMIND_RSVP; R02 REVIEW_INVITATION; R04 REVIEW_DATE_OPTIONS;
R05 REVIEW_BUDGET_OPTIONS; R06 REVIEW_ACTIVITY_OPTIONS; R07 REMIND_POLL;
R08 REVIEW_OVERDUE_POLL. Urgency comes from referenced deterministic insights.

The additive migration extends Recommendation with evidence/fingerprint, action,
draft, provider/model, version and decision timestamp/organizer foreign key.
Nullable new fields preserve legacy records; legacy evidence is not invented.
A nullable unique pendingKey prevents duplicate pending evidence/action combinations.
Event gains a UUID generation lease and expiry. Existing enums remain unchanged.

## API and concurrency

All routes are organizer-owned under `/api/v1/events/:eventId/recommendations`:

- GET lists up to 100 rows in stable descending creation/ID order, provenance,
  stale flags and provider availability. `nextCursor` is the last returned row ID
  when another page exists; pass it as `?cursor=<uuid>` to reach older pending
  decisions. Each query fetches at most 101 rows plus one event-scoped cursor
  lookup. Invalid or cross-event cursors return 400; other filters are rejected.
  Concurrent inserts do not shift older pages. The dashboard offers older/newest
  navigation and returns to the newest page after a decision or generation.
- POST `/generate` takes `{}`. Only active OPEN events qualify. Generation requires
  an explicit click, never a dashboard load. Persistent fixed-window limits allow
  20 attempts per organizer and five per event per hour, including failures.
- POST `/:id/approve` and `/:id/dismiss` take `{version}`. Only PENDING transitions
  are allowed; duplicate identical decisions at the original version are idempotent.
  Opposite/stale decisions return 409. Approval requires active OPEN event and fresh
  evidence. Stale/canceled-event suggestions may still be dismissed for cleanup.

Authentication, event ownership, no-store, strict JSON and existing same-origin
CSRF requirements apply. Participant sessions cannot access these endpoints.
The shared coordination reader retains read-only REPEATABLE READ for acquisition
and listing. Mutations take the existing event row lock shared with cancellation,
RSVP, invitation and poll writes, then recheck evidence. Generation also rechecks
session validity after the provider call; decisions recheck after lock acquisition.

A 60-second event lease rejects overlapping generation; release is fenced by UUID
so an old request cannot release a replacement lease. Expired leases are reclaimable.
Final persistence requires a still-live matching lease and current evidence.
A retry reuses identical pending rows; new generation after a decision is allowed.
Audit creation and recommendation persistence/decisions share one transaction.
Audit failure rolls everything back. No execution capability is called on approval.

## Dashboard and operational limits

The dashboard shows explicit generation, provenance, evidence, rationale, optional
draft preview, pending/approved/dismissed status and stale warnings. Request epochs
and component cleanup discard superseded replies after refresh/event switch/logout.
Failures clear old actionable data. Generation is unavailable when disabled.
Local test output is labeled as such, not represented as live AI.

Run the existing CI commands in README with the disposable database runners.
Adversarial tests cover output validation/privacy, leases, duplicate generation,
authorization/CSRF, evidence and cancellation races, decision conflicts, audit
rollback and session invalidation. Browser tests exercise explicit generation,
approval, failure clearing and mobile layout. Exact executed results are in backlog.

No live provider has been contacted or validated. External provider idempotency,
refusal/rate-limit mapping, model safety, cost controls and deployment credentials
require a separately reviewed adapter. Retention, production topology/edge limits,
recovery delivery operations, broader accessibility and staging acceptance remain
GOS-013/GOS-014 release gates. No integration or deployment is claimed here.

## Verification commands

Use Node 22.23.5 and npm 10.9.8. Set TEST_DATABASE_URL to the dedicated loopback
PostgreSQL control database ending in /groupos_test. Set DATABASE_URL to a local
development/test URL for schema commands. Never use production credentials.

```sh
npm ci --no-audit --no-fund
npm ls --all
npm audit
npm run db:validate -w @groupos/api
npm run db:generate -w @groupos/api
npx tsc --noEmit -p apps/api/tsconfig.json
npm run test -w @groupos/api
npm run test:db -w @groupos/api
npm run build -w @groupos/web
npm run test:e2e -w @groupos/web
git diff --check
```

The database runner creates a fresh database, applies the original baseline,
populates legacy records (including Recommendation), upgrades all migrations,
repeats deployment, verifies empty drift and runs integration tests. The Chromium
runner separately applies the entire migration chain directly to a fresh database.
Both remove their own databases in finally blocks. Chromium must be installed;
use `npx playwright install chromium` if it is not already available.

## Final review and parallel local preview

Legacy RULE rows are labeled as deterministic rules, not AI output. Legacy rows
without evidence cannot be approved but can be dismissed without changing provenance.

To test alongside the GOS-009 preview, set `GROUPOS_TEST_API_PORT=4101` and
`GROUPOS_TEST_WEB_PORT=3001`. Build web with
`GROUPOS_API_ORIGIN=http://127.0.0.1:4101`, then run the browser suite with the
same test port variables. The runner checks the built rewrite destination before
creating any database or starting browsers, to avoid sending test requests to an
unrelated local application. Defaults remain 4100/3000 for CI. Both listeners bind
to loopback; tests create only random `groupos_test_*` databases and never migrate
`groupos_demo_gos009` or adopt/stop preview processes.


## Final follow-up: evidence and transaction boundaries

All existing-event API evidence mutations take the same Event FOR UPDATE lock:
event timing/status edits and cancellation; participant creation and invitation
issuance/reissue/revocation/acceptance; RSVP updates; poll creation, edits,
closure/cancellation and ballot submission. Recommendation persistence and decisions
also take that lock. A writer committed before acquisition is included in the
subsequent freshness check; a writer waiting behind approval may change evidence
after approval. Approval does not freeze future event changes. New-event creation
has no existing recommendations. Expired participant-session cleanup deletes only
already-expired sessions and does not restore usable access.

Organizer logout/password reset do not acquire the Event lock. Authentication is
rechecked after lock acquisition (and after provider completion), but session/user
rows are not held locked through commit: invalidation committed before the recheck is
rejected; invalidation after that read can overlap an in-flight decision. Expiration
is assessed at the check timestamp, not guaranteed through commit. No stronger
revocation-at-commit or wall-clock serialization guarantee is claimed.

The coordination engine sorts insight IDs, affected participant IDs and aggregate
option counts with deterministic tie breakers. Consequently evidenceKey receives
canonical engine output even when participant, poll, option and ballot rows arrive
in different orders. Evaluation time is omitted; meaningful membership, vote or
option changes still invalidate affected evidence. Regressions cover these cases,
old pending history access, and an observed PostgreSQL Event lock wait followed by
stale approval rejection and no approval audit write.
