# GroupOS MVP backlog

Status: **planned** unless explicitly linked to implementation and passing checks. Prioritize vertical slices over infrastructure-only work.

| ID | Priority | Deliverable | Acceptance evidence | Status |
| --- | --- | --- | --- | --- |
| GOS-001 | P0 | CI baseline and reproducible install | API tests, API typecheck, web build pass on PR | Verified complete |
| GOS-002 | P0 | PostgreSQL + Prisma schema and migrations | [PR #3](https://github.com/olamide87/groupos/pull/3), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/43561329745), [database design](database.md) | Integrated and verified |
| GOS-003 | P0 | Organizer account authentication | [PR #4](https://github.com/olamide87/groupos/pull/4), [passing CI](https://github.com/olamide87/groupos/actions/runs/43753618250), [authentication](authentication.md) | Integrated and verified; release blockers open |
| GOS-004 | P0 | Event CRUD with organizer authorization | [PR #5](https://github.com/olamide87/groupos/pull/5), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/43758042982), [event API](events.md) | Integrated and verified |
| GOS-005 | P0 | Secure participant invitations | [PR #6](https://github.com/olamide87/groupos/pull/6), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/43809499661), [invitation contracts](invitations.md) | Integrated and verified |
| GOS-006 | P0 | Participant RSVP and response history | [PR #7](https://github.com/olamide87/groupos/pull/7), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/44228010822), [RSVP contracts](rsvps.md) | Integrated and verified |
| GOS-007 | P0 | Date/budget/activity polls | [PR #8](https://github.com/olamide87/groupos/pull/8), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/44235342664), [poll contracts](polls.md) | Integrated and verified |
| GOS-008 | P0 | Organizer dashboard | [Merged PR #9](https://github.com/olamide87/groupos/pull/9), [final-head CI](https://github.com/olamide87/groupos/actions/runs/44669709111), [dashboard contracts](dashboard.md); squash `58243b1300bf7453d3d07d4e2d192730dd14ed64` | Integrated and verified; production release gates open |
| GOS-009 | P1 | Coordination Intelligence rules | [PR #12](https://github.com/olamide87/groupos/pull/12), merge `d7e782323522ed947bd239fea8f63719ac06e824`, [post-merge CI 46305457782](https://github.com/olamide87/groupos/actions/runs/46305457782); 26 API, 90 database and 8 Chromium tests (124 total), zero vulnerabilities | Integrated and post-merge CI verified |
| GOS-010 | P1 | AI suggestion generation with organizer approval | [Merged PR #13](https://github.com/olamide87/groupos/pull/13), merge `84f65a8b7968f21198ffa13175af416a70c2da01`, [post-merge CI 46796560789](https://github.com/olamide87/groupos/actions/runs/46796560789): 33 API, 103 database, 12 Chromium tests (148 total), zero failures/skips/vulnerabilities | Integrated and verified; deterministic test provider only; real AI integration open |
| GOS-011 | P1 | Opt-in email reminders | Consent/opt-out and delivery integration tests | Planned |
| GOS-012 | P1 | Shareable finalized itinerary | Participant-scoped access and E2E tests | Planned |
| GOS-013 | P0 | Security and operational readiness | [Dependency review](dependency-security.md), [merged PR #11](https://github.com/olamide87/groupos/pull/11), [post-merge CI](https://github.com/olamide87/groupos/actions/runs/45952218324), [deployment boundary](deployment.md) | Dependencies and auth/edge integrated and CI verified; operational/staging gates open; incomplete |
| GOS-014 | P0 | Release acceptance | All DoD evidence linked, owner sign-off | Planned |

Verified evidence: [PR #2](https://github.com/olamide87/groupos/pull/2), commit `9e9062810be81bfeff38c98609b7e45ca7b85760`, and [successful GitHub Actions run](https://github.com/olamide87/groupos/actions/runs/43554713588). The Node.js 22 CI job passed `npm ci --no-audit --no-fund`, `npx tsc --noEmit -p apps/api/tsconfig.json`, `npm run test -w @groupos/api`, and `npm run build -w @groupos/web`.

## Next implementation task

GOS-010 independent-review follow-up (2026-12-01): added bounded recommendation
history cursors and dashboard navigation so older pending keys remain decidable.
Added reordered-snapshot fingerprint, observed Event-lock contention, pagination,
and browser history regressions; documented the separate session-invalidation race
boundary. Node 22.23.5/npm 10.9.8 clean install, dependency graph, zero-vulnerability
audit, Prisma validation/generation, populated migration upgrade, repeat deployment,
empty drift, API TypeScript and web production build passed. All 33 API unit,
103 PostgreSQL integration and 12 Chromium tests passed (148 total), zero failures
or skips. Initial redirected Prisma generation exited 1 without a useful diagnostic;
a direct retry succeeded. No schema/dependency changes. Test databases were removed;
preview HTTP checks remained 200, with its original five migrations, one event,
12 participants, eight RSVPs and 24 votes. Generated Next declarations were excluded.
At local review these seven-file changes were uncommitted; PR CI above covers
only the original remote head. Publication requires separate exact-head CI. No integration/deployment is claimed.
Deterministic local-test output is still the only provider; real AI and existing
GOS-013/GOS-014 release gates remain outstanding.

GOS-010 final adversarial review (2026-12-01): preserved the uncommitted implementation
and the isolated GOS-009 preview. Corrected legacy RULE provenance labeling and
added coverage for provider configuration, byte bounds, organizer-wide limits across
events/normalized IDs, stored-text/credential exclusion and legacy review behavior.
Lease fencing, duplicate prevention, evidence freshness, ownership/session/CSRF checks,
atomic decisions and audit rollback remain intact. No execution or messaging was added.

Node 22.23.5/npm 10.9.8 clean npm ci installed 168 packages. Dependency graph and
audit passed (zero vulnerabilities), Prisma validation/generation, migration upgrade
with legacy preservation, repeat deployment, empty drift, TypeScript and web build
passed. Final results: 32 API + 101 PostgreSQL + 11 Chromium = 144 passing tests,
zero failures/skips. The new exact provenance assertion initially exposed a trailing
separator for a missing legacy model; conditional rendering fixed it without weakening
the assertion, and the complete browser suite passed afterward.

Browser verification used ports 3001/4101 and a checked build-time API rewrite;
the existing preview stayed on 3000/4100. Cleanup found zero disposable databases.
The preview still returns HTTP 200, retains exactly its original five migrations,
one event, 12 participants, eight RSVPs and 24 votes, and its tracked worktree is clean.
No demonstration database migration or frontend redesign occurred. This supersedes
the earlier commit-review-pending note; commit/push/PR preparation is authorized,
while exact-head remote CI and engineering merge review remain required.
The provider remains deterministic local-test only, disabled by default; real AI
integration and all GOS-013/GOS-014 operational/release gates remain outstanding.


GOS-009 integrated through [PR #12](https://github.com/olamide87/groupos/pull/12)
at `d7e782323522ed947bd239fea8f63719ac06e824`.
[Post-merge CI 46305457782](https://github.com/olamide87/groupos/actions/runs/46305457782)
passed. Final feature head `523ae73b96b77a586864f720e13b542de263a8b2` passed
[CI 46302329721](https://github.com/olamide87/groupos/actions/runs/46302329721):
26 API, 90 PostgreSQL and 8 Chromium tests (124 total), zero failures/skips and
zero reported vulnerabilities. This supersedes the historical pending notes below.

GOS-010 local verification (2026-11-29): branch `feat/gos-010-ai-recommendations`
from `d7e782323522ed947bd239fea8f63719ac06e824`. Node 22.23.5/npm 10.9.8 clean
npm ci installed 168 packages. Dependency graph/audit passed (zero vulnerabilities).
Prisma validation/generation, fresh migration, populated legacy upgrade including
Recommendation preservation, repeat deployment, empty schema drift, API TypeScript
and frontend production build passed. 30 API unit tests, 99 PostgreSQL integration
tests and 10 Chromium scenarios passed (139 total, zero failures/skips).
Desktop/mobile screenshots were inspected. Disposable database cleanup returned
zero remaining databases; owned test services were stopped. The system PostgreSQL
service was not modified. Generated Next declarations and private verification
artifacts are excluded from the implementation diff.

The first database run exposed the expected migration-list assertion needing the
new additive migration; the first browser run exposed an encoded punctuation
literal in a new fixture. Both were corrected and full affected suites passed.
Initial sandbox installation was stopped before a successful network-enabled clean
install; Prisma generation also required network access. No assertions or security
controls were weakened. See [recommendation contracts](recommendations.md).
No live provider, commit, PR, integration or deployment is claimed. GOS-013/GOS-014
gates remain open; this is ready for commit review, not overall feature release.


GOS-009 final-review follow-up (2026-11-29): replaced repeated snapshot scans with
participant/poll indexes, preserving query limits, privacy selections, read-only
repeatable-read behavior and rule output. Added mixed multi-select/empty/legacy
ballot equivalence coverage across polls and historical invitations; overflow
coverage remains intact. API TypeScript, 26 API unit tests and 90 disposable-database
integration tests passed locally with zero failures/skips; migration and drift
checks passed. Follow-up commit CI remains pending; final-head evidence is maintained on PR #12. Not integrated;
GOS-013 operational/staging release gates remain open.

GOS-009 (2026-11-27): implementing locally on `feat/gos-009-coordination-intelligence`
from verified PR #11 merge `dfbcc3fbedfed43f30fab20ec8b8453d3cd8af11`.
Both post-merge runs [45952218324](https://github.com/olamide87/groupos/actions/runs/45952218324)
and [45952226658](https://github.com/olamide87/groupos/actions/runs/45952226658) passed.
This supersedes the historical GOS-013 commit/CI-pending notes below. Production
proxy/firewall/edge throttling, provider idempotency, scheduler monitoring, native
systemd validation, retention and staging acceptance remain unresolved. No deployment
or overall GOS-013/MVP completion is claimed.

GOS-013 integration evidence: PR #11 final head `ebe8c32f863de7086eb58cdb3ec7d8c907dcc258`
passed [CI run 45950900537](https://github.com/olamide87/groupos/actions/runs/45950900537).
The integrated baseline passed post-merge run 45952218324: 16 API unit tests,
84 database integration tests and 7 Chromium tests (107 total), with zero audit
vulnerabilities. Authentication and edge hardening are integrated, not deployed;
the operational and staging blockers above remain open.

GOS-009 local verification (2026-11-27, reviewed 2026-11-29): Node 22.23.5/npm
10.9.8 clean npm ci installed 168 packages; dependency graph and audit exited 0
(zero vulnerabilities). Prisma validate/generate, fresh/legacy upgrade/repeat
migrations and empty drift, API TypeScript, 26 API tests, 89 database tests,
frontend production build and 8 Chromium E2E tests passed (123 tests, no skips).
Browser coverage includes separate participant RSVP updates, explicit refresh,
failed refresh/private-state clearing and session expiry; desktop/mobile screenshots
were inspected. Two new fixture setup errors were corrected without changing auth
or database constraints. Initial Prisma engine retrieval needed network permission;
the retry passed. The final API/build/browser rerun covered wording and unsupported
legacy currency handling. Disposable databases and owned test services were cleaned
up. No schema, dependency or lockfile changes. No commit, PR CI, messages or deployment
are claimed for GOS-009. Review and approval are the next step.

Review on 2026-11-29 reconfirmed the unchanged integrated base and refreshed npm
audit (exit 0, zero vulnerabilities). Only documentation changed after the final
API/build/Chromium run. The local test PostgreSQL service was no longer listening
on port 55433, so today's additional cleanup query could not connect; the completed
2026-11-27 runners and cleanup query had already verified removal. No fresh full-suite
run on 2026-11-29 is claimed. Generated Next.js declarations were removed from the
diff; verification scripts, logs and screenshots remain ignored.

Phase 2 full local verification (2026-11-26): on branch `fix/gos-013-auth-edge-hardening`, base `2ffd29d9cb53905f1a9bb12ef65d3c0b167bd10b` (merged PR #10), Node 22.23.5/npm 10.9.8 passed clean npm ci (168 packages), npm ls --all, npm audit (zero vulnerabilities), Prisma validate/generate, API TypeScript, 16 API tests, 82 PostgreSQL integration tests, baseline/upgrade/redeploy/empty-drift checks, frontend production build and 7 Chromium E2E tests. Three Next proxy-mode assertions also passed. Added trusted-proxy invitation limiter coverage and corrected retry tests so worker error handling cannot swallow their assertions. The service example explicitly sets production mode. No dependency or schema changes. Disposable databases were confirmed absent; the pre-existing local test PostgreSQL service was left running. Native systemd validation could not initialize the installed WSL cgroup manager; examples require Linux-host verification. Changes remain uncommitted with no Phase 2 PR/CI or deployment. Commit/push approval, CI, real topology/provider/scheduler validation and the broader release gates remain outstanding. Earlier focused-only notes below are historical.

Phase 2 (2026-11-22): PR #10 merge `2ffd29d9cb53905f1a9bb12ef65d3c0b167bd10b` confirmed before work. Existing auth/edge implementation is being completed on `fix/gos-013-auth-edge-hardening`. Full regression verification is delegated to the developer; no PR, deployment or production provider verification is claimed. See [manual verification commands](deployment.md#developer-verification). Earlier CI/approval notes below are historical.

Phase 2 focused evidence (2026-11-22): API TypeScript exited 0; five proxy/HTTP health-isolation unit tests and seven selected PostgreSQL authentication/recovery tests passed with zero failures. Migration baseline/upgrade/repeat deployment and empty drift passed as part of the disposable runner. Three Next proxy-mode assertions passed. The initial focused harness loaded unrelated teardown hooks and failed; the corrected auth-only filter passed. The old temporary PostgreSQL runtime/cluster had missing files; a separate local PostgreSQL 17.7 test runtime/cluster was created without altering application data. Full install/audit/graph, complete API/integration suite, build and Chromium verification remain pending developer execution. No PR or release completion is claimed.
**GOS-013:** Auth/edge work is integrated through PR #11 with passing CI; address the remaining production-readiness gates. Dependency remediation was integrated in PR #10. Historical audit/review notes below describe their original snapshots; current dependency evidence is in [the GOS-013 review](dependency-security.md).

GOS-013 dependency verification (2026-11-20): removed unused Zod, updated PostCSS to 8.5.23 and Effect to 3.22.1 through scoped overrides, retained patched deepmerge-ts 8.0.0, and pinned Node 22/npm 10.9.8 to avoid npm 11.13.0 workspace override resolution problems. Clean install, Prisma validation/generation, API TypeScript, migration upgrade/redeploy/empty drift, 11 API tests, 77 database tests, production frontend build and 7 Chromium tests passed. Full npm audit changed from six affected packages (five high, one moderate) to zero; npm ls changed from ELSPROBLEMS to exit 0. All disposable databases and owned test services were cleaned up. PR CI/review is pending. Dependency findings are resolved in the tested graph, not suppressed; production recovery/proxy/edge/retention, broader accessibility/browser assessment, staging and release sign-off remain open. GOS-013 and the MVP are not complete.

GOS-007 integration (2026-11-18): confirmed approved head `46f07ecd461009ad4f5477f366e2642f87635dba`, development target and green CI before squash-merging PR #8 as `60bbe0f85d6be53420bc0c2193de984e97eeb5c5`. Local development was synchronized. Installation, Prisma validation/generation, TypeScript, 11 API tests, 77 integration tests, fresh/upgrade/repeat migrations with empty drift and frontend build all exited 0. [Post-merge push CI passed](https://github.com/olamide87/groupos/actions/runs/44235342664). Security advisories, production-readiness blockers and the deepmerge-ts compatibility diagnostic remain unresolved. Earlier review notes below are historical.

GOS-006 integration (2026-11-17): final review found no material security/concurrency issue. PR #7 targeted the development branch and final-head CI passed. Approved squash merge `39a71de8f1a977657f747eec73e664236a58f4d6` was verified and the local development branch synchronized. Post-merge installation, Prisma validation/generation, TypeScript, 11 API tests, 60 integration tests, fresh/upgrade/repeat migrations with empty drift, and frontend production build all exited 0. [Post-merge push CI passed](https://github.com/olamide87/groupos/actions/runs/44228010822). Existing dependency and production-readiness blockers remain unresolved. Earlier review notes below are historical.

GOS-005 integration (2026-11-15): approved squash merge `711ddf3c505816682399e94a0f6a18f27df96514`. Local development was synchronized and passed installation, Prisma validation/generation, fresh/upgrade/repeat migrations and empty-drift checks, TypeScript, 11 API tests, 47 integration tests and frontend build (all exit 0). [Post-merge push CI passed](https://github.com/olamide87/groupos/actions/runs/43809499661). All dependency and production-readiness blockers remain unresolved. Earlier review notes below are historical.

GOS-004 integration (2026-11-15): approved squash merge `ccd35634d5a0b5e262f93292a5a8783c015cc025`. The local development branch was synchronized and passed installation, Prisma validation/generation, fresh/upgrade/repeat migrations and empty-drift checks, API typecheck, 11 API tests, 35 database/authentication/event integration tests, and frontend production build (all exit 0). [Post-merge push CI passed](https://github.com/olamide87/groupos/actions/runs/43758042982). Security and production-readiness blockers remain unresolved. Earlier review notes below are historical.

GOS-003 integration (2026-11-15): approved squash merge `0728fe0f08e071e0a18c36fe98bbce583ac83cdf`. The synchronized development branch passed clean `npm ci`, Prisma validation/generation, fresh/upgrade/repeat migration and drift checks, API typecheck, 11 API tests, 27 database/authentication integration tests, and frontend production build (all exit 0). Dependency and production-readiness release blockers remain unresolved. Historical pre-integration review notes below record the earlier state.

GOS-002 integration: approved squash merge `07177ca6e9b74ccfa3028e03acba0b71bd280969`. The synchronized development branch passed Prisma validation/generation, fresh migration and repeat-deploy/drift checks, API typecheck, 6 API tests, 9 database tests and the frontend production build, all exit 0. Post-merge CI passed. The security release blockers below remain open.

GOS-001 was integrated by [PR #2](https://github.com/olamide87/groupos/pull/2), squash commit `3af7135c08ba5594cc7848848ed77d8246a7f1dd`. [Post-merge CI passed](https://github.com/olamide87/groupos/actions/runs/43556040217); Node.js 22 local clean install, typecheck, API test (1 passed) and web build also passed.

GOS-002 local verification (2026-11-13, Node.js 22.23.5): a single clean `npm ci --no-audit --no-fund` installed 165 packages and exited 0. Prisma validation and generation, API TypeScript checks, API tests (6 passed, 0 failed), database integration tests (9 passed, 0 failed), and the frontend production build all exited 0. The generated initial migration applied to a fresh disposable PostgreSQL 17.7 database; repeated deployment was a no-op and schema drift was empty. The test runner removed its database and the temporary server was stopped. [PR CI](https://github.com/olamide87/groupos/actions/runs/43559278098) passed all required checks on implementation commit `3090361e2ad5d0d4f62c677aee2b517c7f9957a4`, using a PostgreSQL 17 service container. PR #3 was subsequently integrated in squash commit `07177ca6e9b74ccfa3028e03acba0b71bd280969`. See [setup](../README.md) and [database design](database.md).

GOS-003 local verification (2026-11-14, Node.js 22.23.5): dependency installation, Prisma validation/generation, API TypeScript checks, API tests (10 passed), database/authentication integration tests (24 passed), and frontend production build exited 0. Migration verification applied the baseline to a fresh disposable PostgreSQL 17.7 database, preserved a populated legacy organizer/event during the authentication upgrade, redeployed without pending migrations, and found no schema drift. The runner removed its disposable database. A separate HTTP smoke test through the production frontend proxy passed signup, login, identity lookup, local-only recovery, reset, old-session revocation and logout. All disposable test databases were confirmed removed and the temporary PostgreSQL server was stopped. Browser rendering could not be verified because the browser automation host was unavailable. [PR #4 CI](https://github.com/olamide87/groupos/actions/runs/43674381892) passed clean `npm ci`, Prisma validation/generation, typecheck, API tests, database integration tests and the web build for implementation commit `43bedb1338dc4d2128118105446e7a27dd76bd56`. See [authentication contracts, setup and operational boundaries](authentication.md). Human review and the security release blockers remain open; this item is not marked complete.

GOS-013 release blockers: `npm audit` exits 1 with 3 affected packages (2 high: Zod and PostCSS; 1 moderate: Next.js via PostCSS; 0 critical). Rechecked on 2026-11-14 for GOS-003: the same three findings remain, with no additional affected packages and no new dependencies introduced. These findings require dependency remediation before release. See [security evidence](database.md#dependency-security-evidence). Both the lockfile and installation resolve `deepmerge-ts` 8.0.0; the audit no longer reports the Prisma tooling advisory, and Prisma/migration checks pass with the override. Production recovery delivery/scheduling and trusted-proxy/edge-limit configuration also require separate owner setup and verification before release; no real emails or production infrastructure were used.

GOS-003 security review (2026-11-15): corrected recovery delivery of tokens that expired or were revoked after batch selection; added adversarial coverage for fixation, absolute expiry/auth-version revocation, normalized account limits and proxy-header spoofing, all auth POST CSRF checks, reset replay, and mocked delivery configuration. Local Node.js 22 verification passed installation, Prisma validation/generation, API typecheck, 11 API tests, 27 database/authentication tests, migration upgrade/redeploy/drift checks and frontend build (all exit 0). Disposable databases were removed and the test server stopped. Audit still exits 1 with the same Zod/PostCSS/Next.js findings (2 high, 1 moderate, 0 critical). See the [security review and remaining release concerns](authentication.md#security-review-2026-11-15); final-commit CI evidence is recorded on [PR #4](https://github.com/olamide87/groupos/pull/4). Merge approval remains required; GOS-004 starts only after integration.

GOS-004 local verification (2026-11-15, Node.js 22.23.5): installation, Prisma validation/generation, API TypeScript checks, 11 API tests, 35 database/authentication/event tests (including 8 new event tests), fresh/upgrade/repeat migration and empty-drift checks, and frontend production build all exited 0. The [event API](events.md) supports creation, owner-scoped listing/viewing/updating and idempotent cancellation, with shared CSRF protection, transactional audit records, invitation revocation and concurrency tests. No schema or dependency changes were introduced. Final PR CI and human review remain required; GOS-004 is not marked complete. The unresolved Zod/PostCSS/Next.js advisories, production recovery/proxy configuration and browser UI verification concerns remain unchanged.

GOS-004 PR verification: [CI run](https://github.com/olamide87/groupos/actions/runs/43755102110) passed every required step on implementation commit `98daff781505b554cec5d4cb7887065fdf129459`, including clean `npm ci`, Prisma, API typecheck/tests, all database/authentication/event integration tests and frontend production build. Local disposable database cleanup was confirmed and the temporary server stopped. Human review and merge approval remain pending; security release blockers are unchanged.

GOS-005 local verification (2026-11-15, Node.js 22.23.5): installation, Prisma validation/generation, TypeScript, 11 API tests, 47 database/authentication/event/invitation integration tests (12 new invitation tests), migration upgrade/repeat/empty-drift checks and frontend production build all exited 0. The generated additive migration preserved a legacy participant and invitation. An HTTP smoke through the production frontend verified invitation page security headers, issuance, acceptance, scoped read, replay rejection and revocation. It used a disposable database and synthetic participant; no messages were sent. Browser-rendered interaction remains unverified. Audit was rerun: the same 3 affected packages remain (Zod/PostCSS high, Next.js moderate, 0 critical), exit 1; no dependencies were added. See [contracts and security boundaries](invitations.md). Final PR CI and explicit merge approval remain required; GOS-005 is not marked complete.

GOS-005 PR verification: [CI passed](https://github.com/olamide87/groupos/actions/runs/43765379992) for implementation commit `62a5372b43ad8115d66efa1c70b4e532238f0af7`: clean `npm ci`, Prisma validation/generation, TypeScript, API and database/authentication/event/invitation tests, and frontend build. All local disposable databases were confirmed removed and the temporary PostgreSQL server stopped. Final-head evidence is maintained on [PR #6](https://github.com/olamide87/groupos/pull/6). Human review/merge approval and the recorded security release blockers remain open.

GOS-006 local verification (2026-11-15, Node.js 22.23.5): installation, Prisma validation/generation, TypeScript, 11 API tests, 60 integration tests (13 new RSVP tests), fresh/upgrade/repeat migrations with legacy RSVP/history preservation and empty drift, and frontend production build all exited 0. A production-frontend HTTP smoke passed invitation acceptance, RSVP creation, duplicate retry, update, history, owner summary and revocation denial. Tests cover stale-version conflicts, concurrent duplicates/edits, cancellation, authorization, expiry and atomic rollback on a forced history constraint failure. The [RSVP contract](rsvps.md) documents versioning and retention. Browser-rendered interaction remains unverified. Audit still exits 1 with Zod/PostCSS high and Next.js moderate (3 affected packages, 0 critical); no dependencies were added. PR CI and explicit merge approval remain required; GOS-006 is not marked complete.

GOS-006 PR verification: [CI passed](https://github.com/olamide87/groupos/actions/runs/43811052685) on implementation commit `f553bf7e49793b85a134d7807fdd7d4546c0469d`, including clean `npm ci`, Prisma, TypeScript, API/integration tests and frontend build. All local disposable databases were confirmed removed and the temporary PostgreSQL server stopped. Final-head verification is recorded on [PR #7](https://github.com/olamide87/groupos/pull/7). Human review/merge approval and the recorded release blockers remain open.

GOS-007 local verification (2026-11-17, Node.js 22.23.5): clean `npm ci --no-audit --no-fund` (165 packages), Prisma validation/generation, TypeScript, 11 API tests, 77 integration tests (17 poll tests), fresh/legacy upgrade/repeat migrations with preserved votes and empty drift, and frontend production build all exited 0. Production-frontend HTTP smoke passed invitation/RSVP and poll creation, voting, retry, update, aggregate results, closure and revocation denial. Poll tests cover version conflicts, concurrency, question/option immutability after voting, all poll kinds, none-available responses, authorization, expiration/revocation, cancellation races, foreign keys and forced audit-write rollback. [Poll contracts](polls.md) describe API/UI, migration compatibility, retry and retention boundaries. Browser-rendered interaction remains unverified. PR CI and explicit approval remain required; this item is not marked complete.

GOS-007 security evidence: refreshed `npm audit` exits 1 with the same three affected packages: Zod high, PostCSS high and Next.js moderate; zero critical. No dependencies were added and the lockfile is unchanged. `deepmerge-ts` resolves to 8.0.0 under the existing override; `npm ls deepmerge-ts` reports ELSPROBLEMS against Prisma config's declared 7.1.5 range. This compatibility diagnostic is not an audit remediation claim; clean installation and Prisma validation/generation/migration tests passed. Dependency remediation, production recovery/proxy/edge configuration, retention policy and browser verification remain release blockers.

GOS-008 local verification (2026-11-19, Node.js 22.23.5): resumed the existing implementation without discarding work. Installation, Prisma validation/generation, API and browser-runner TypeScript checks, 11 API unit tests, 77 database integration tests, fresh/upgrade/repeat migrations with empty drift, frontend production build (including web TypeScript) and 7 Playwright Chromium E2E scenarios all exited 0. The earlier clean `npm ci` installed 168 packages successfully. Browser scenarios cover organizer signup/login/logout, event CRUD, invitation generation/copy/reissue/revocation, participant RSVP/voting, aggregates/history, mobile layout and keyboard focus, cross-account denial, expiry, loading/network/stale-version failures, failed issuance input retention, failed reissue confirmation, stale refresh action removal, revoked metadata secret clearing and UTC millisecond preservation. Desktop/mobile screenshots were inspected. Disposable databases were confirmed absent and the local test server stopped. No deployment, real messages or production infrastructure were used. Functional implementation is verified locally; PR CI and human approval remain required, and release acceptance is not complete.

GOS-008 security audit (2026-11-19): `npm audit` exits 1 with **6 affected packages: 5 high, 1 moderate, 0 critical**. Zod/PostCSS remain high and Next.js remains moderate. Newly reported relative to the earlier audit is [Effect Schema.TemplateLiteral ReDoS](https://github.com/advisories/GHSA-7589-6fvf-x4pw), affecting `effect` and its `@prisma/config`/`prisma` tooling chain (all high in npm's report). Effect 3.21.0 already exists in the base lockfile; this dashboard adds only pinned Playwright development packages. None of these findings is marked resolved. `deepmerge-ts` remains 8.0.0 and `npm ls` still exits 1 with ELSPROBLEMS against Prisma config's declared 7.1.5 range. Production recovery/proxy/edge/retention setup, broader accessibility/cross-browser assessment and deployment verification remain open. The previous browser-host limitation was bypassed using actual isolated Chromium tests, not by treating HTTP-only checks as browser evidence.

GOS-008 PR verification: [CI passed](https://github.com/olamide87/groupos/actions/runs/44669328817) on implementation commit `e240f71fbec9fa137c921e5f04e886f1b59d6afc`, including clean npm ci, Prisma validation/generation, API TypeScript, API/database tests, frontend production build and isolated Chromium E2E tests. Final-head checks are maintained on [PR #9](https://github.com/olamide87/groupos/pull/9), targeting `feat/standalone-foundation`. Functional acceptance is verified; integration requires explicit approval. Security and production-readiness blockers remain open, and nothing has been deployed.

## Agent operating constraints

GOS-013 PR verification: implementation commit `f2d6e2826143b3109b71c9629473d5f1d7b4c606` passed [Linux CI](https://github.com/olamide87/groupos/actions/runs/44866010093), including clean installation, full dependency graph/audit, Prisma, TypeScript, API/database/migration tests, frontend build and Chromium E2E. Final-head checks are maintained on [PR #10](https://github.com/olamide87/groupos/pull/10). This supersedes the earlier CI-pending note; integration still requires explicit approval. All non-dependency production-readiness gates remain open.

GOS-007 PR verification: [CI passed](https://github.com/olamide87/groupos/actions/runs/44230339939) on implementation commit `e47e69133fdc85fd8b3ef39ae0b3011df180c5fb`, including clean `npm ci`, Prisma validation/generation, TypeScript, API tests, migrations/integration tests and frontend build. All disposable local databases were confirmed removed and the temporary PostgreSQL server stopped. Final-head evidence is maintained on [PR #8](https://github.com/olamide87/groupos/pull/8). Human review/merge approval and all recorded security/production-readiness blockers remain open; GOS-007 is not marked complete.

- GroupOS is standalone; do not introduce AgentBook imports, authentication dependencies, or required services.
- Never push secrets, run destructive database migrations, contact real invitees, incur paid-service charges, merge to main, or deploy production without explicit approval.
- Keep each PR scoped to one backlog item where practical.
- Update this file with commit/PR/CI evidence rather than optimistic completion claims.


## Mobile UX workstream

| ID | Scope | Status |
| --- | --- | --- |
| UX-001 | Shared mobile-first design system; [tokens and usage](design-system.md) | Integrated via PR #14 at ea5a583; post-merge CI verified (152 tests); not deployed |
| UX-002 | Participant invitation, RSVP and voting experience; [flow and lifecycle](participant-experience.md) | Integrated via PR #15 at 2118830; foundation push CI verified (162 tests); not deployed |
| UX-003 | Organizer dashboard and navigation; [workspace and recovery](organizer-workspace.md) | Integrated via PR #16 at 7aed96f; foundation push CI verified (180 tests); not deployed |
| UX-004 | Action Center hierarchy; [presentation and review](action-center.md) | Integrated via [PR #17](https://github.com/olamide87/groupos/pull/17) at 57ce810. [Foundation CI](https://github.com/olamide87/groupos/actions/runs/49957045495) passed 201 tests. |
| UX-005 | [Branding and onboarding](branding-onboarding.md) | Locally verified with 205 passing tests. Awaiting commit review, PR CI and integration. |
| UX-006 | Accessibility and responsive verification | Planned; broader assistive technology/device acceptance remains open |
| UX-007 | Controlled pilot | Planned; explicit owner approval required |

UX-001 starts from verified merge `84f65a8b7968f21198ffa13175af416a70c2da01`.
Historical GOS-010 pending-integration notes above are superseded by its integrated
row and post-merge CI evidence. Real provider integration and all GOS-013/GOS-014
production readiness, retention, recovery delivery and staging acceptance gates
remain open. At the initial UX-001 verification stage, no UX-002, GOS-011, live AI or deployment work had begun.


UX-001 verification (2026-12-02): resumed existing work without replacing it, using
project-specific Node 22.23.5/npm 10.9.8 from LocalAppData/GroupOS/tools. Clean npm ci
installed 168 packages; dependency graph and audit passed with zero vulnerabilities.
Prisma validation/generation, populated migration upgrade, repeated deployment,
empty drift, API TypeScript and frontend production build passed. All 33 API unit,
103 PostgreSQL integration and 15 Chromium tests passed (151 total), zero failures,
skips or cancellations. Three UX browser tests supplement the original 12; existing
assertions were preserved. After screenshot review, corrected dashboard tab spacing
and participant form/refresh spacing, added spacing assertions and reran the build
and all 15 Chromium tests successfully. No backend, schema, dependency or lockfile
changes were made.

Representative home, account, dashboard, invitation and RSVP/voting views passed
320/375/390/430/768/1024/1440px overflow, clipping and 44px target checks. Keyboard
skip/focus order, accessible names/descriptions, announcements, reduced motion,
contrast, long unbroken event titles and explicit empty date ballots passed.
Before/after synthetic screenshots and a review gallery are ignored local artifacts
in `.local/ux001/`; desktop/mobile screenshots were visually inspected. The zoom
check uses 200% CSS layout scaling, not browser-menu zoom or a full accessibility
certification. Real-device/browser and screen-reader acceptance remains UX-006.

Test runners removed their disposable databases and owned services (zero remaining
`groupos_test_*` databases). The isolated GOS-009 prototype still responds HTTP 200
on 3000/4100, retains five migrations, one event, 12 participants, eight RSVPs and
24 votes, and its tracked worktree is clean. Generated Next declarations were
excluded. At local verification changes were uncommitted and unpushed. Publication requires
exact-head PR CI and independent engineering review; no integration, deployment
or production acceptance is claimed.


UX-001 semantic feedback follow-up (2026-12-03): PR #14 original head
`d8d4b711cea0c665cf98f4dc012b853bf4d70367` passed
[CI 47019081548](https://github.com/olamide87/groupos/actions/runs/47019081548)
with 151 tests. Typed outcome state now gives errors, successes, informational
instructions and recoverable conflicts explicit tones. Stable polite/assertive
regions are mounted empty before population, with one visible message and no
programmatic focus movement. Generic auth/recovery messages and request contracts
are unchanged. The added browser regression verifies stable nodes, clearing,
semantic treatment and keyboard focus; existing privacy/empty-ballot tests remain.

Full local verification on Node 22.23.5/npm 10.9.8 passed: clean npm ci, npm ls --all,
zero-vulnerability audit, Prisma validation/generation, migration upgrade/repeat
application and empty drift, API TypeScript, frontend build, 33 API + 103 database
and 16 Chromium tests = 152 passing, zero failures or skips in the final runs.
Initial browser runs identified test-selector overlap with Next's route announcer
and native disabled-button focus behavior; assertions were scoped to main content
and keyboard submission from the enabled password field. All 16 tests then passed.
Updated synthetic desktop/mobile screenshots remain ignored in `.local/ux001/`;
visual inspection found no overflow or control/layout regression. Screen-reader
speech is not verified. UX-001 awaits exact-head CI and integration; GOS-013/014
release gates and formal MVP acceptance remain open. No deployment is claimed.


UX-001 integrated through PR #14 at `ea5a583aff7e1ad597f207da6424220964fcbb50`.
[Post-merge CI 47279024566](https://github.com/olamide87/groupos/actions/runs/47279024566)
passed all 19 workflow steps: 33 API, 103 PostgreSQL and 16 Chromium tests (152 total),
zero failures/skips/reported vulnerabilities. This supersedes the historical
pending-integration notes above. UX-002 begins from this verified baseline;
GOS-013/014 and formal production acceptance gates remain open.


UX-002 local verification completed 2026-12-05 on
`feat/ux-002-participant-experience`, base `ea5a583aff7e1ad597f207da6424220964fcbb50`.
Node 22.23.5/npm 10.9.8 were verified from LocalAppData/GroupOS/tools. Clean npm ci
installed 168 packages. Dependency graph and audit passed (zero vulnerabilities),
Prisma validation/generation, fresh/populated migrations, repeat deployment and
empty drift passed, as did API TypeScript and the production frontend build.
33 API + 103 PostgreSQL + 26 Chromium tests = 162 passing; zero failures/skips in
final runs. The original 16 browser tests remain, with native-control selectors
updated and behavior assertions preserved; 10 participant regressions were added.

The new flow requires deliberate RSVP and date-unavailability choices. Request-state
corrections preserve unresolved payloads/IDs, distinguish confirmed writes from read
failures, clear inaccessible private state, fence delayed responses, and disable
stale controls during refresh/pagination. No backend contracts changed.
One intermediate strengthened delayed-response test timed out waiting on Playwright's
network-completion observation. It now holds a real authorized GET at the application's
fetch boundary, waits for actual release/delivery and rendering, then asserts no
private state returns. The full 26-test browser suite subsequently passed.
Visual review corrected duplicated visible poll questions, the fresh-invitation
secondary action and directional saved-state copy; build and browser checks were rerun.

Before/after synthetic screenshots for 12 states at 390/1440px, plus 320px long-content
and 200% CSS zoom evidence, are ignored in `.local/ux002/`; gallery: `review.html`.
All seven required viewport widths passed overflow and 44px target assertions.
Native keyboard controls, visible focus, history disclosure and stable feedback
semantics are covered; no actual screen-reader speech or full WCAG claim is made.
The demo retains five migrations, one event, 12 participants, eight RSVPs and 24
votes; both services respond HTTP 200 and its worktree remains clean. Disposable
DB/service cleanup is checked separately from the preserved demo. No API, schema,
dependency or lockfile changes; generated declarations and local artifacts excluded.
At completion of local verification, no UX-002 commit, push, PR, remote CI, merge or deployment had occurred.
GOS-013/014, independent review and formal production acceptance gates remain open.

Final local source review passed before authorized publication. The ten-file scope
contains no backend, schema, dependency or lockfile changes. Exact-head remote CI
must be verified separately; publication does not imply integration or deployment.


UX-002 integration evidence verified for UX-003: PR #15 merged at
`2118830d1678c365e358536c1bc95bb10f8c01a3`.
[Foundation push CI 47600324978](https://github.com/olamide87/groupos/actions/runs/47600324978)
passed all 19 steps, 33 API + 103 PostgreSQL + 26 Chromium = 162 tests,
zero failures/skips and zero reported vulnerabilities. Actual job logs were inspected.
Run 47600328559 also passed those checks, but its checkout was a generated PR merge
ref; it is not the direct foundation push run. This corrects the handoff label and
supersedes earlier UX-002 pending-integration notes. Nothing is deployed.

UX-003 resumed the five manual implementation changes (API client, dashboard page,
composition CSS, People and Decisions); Action Center source had not been changed.
Local follow-up adds persistent uncertain-operation recovery, synchronous submission
and draft guards, invitation receipt verification/expiry, poll-result fencing, focused
section navigation and stable Action Center feedback. Final verification is recorded
below; see organizer-workspace.md. No formal MVP, GOS-013/014 or production gate is closed.


UX-003 independent-review verification (2026-12-09): on
`feat/ux-003-organizer-workspace`, unchanged HEAD/base
`2118830d1678c365e358536c1bc95bb10f8c01a3`, all four corrections are implemented:
runtime mutation receipts inside the operation guard; epoch checks before expiry
side effects; validated operation-specific bounded reconciliation; and owner-scoped
drafts preventing one mounted form from discarding another's unfinished work.
Successful headers followed by a broken body retain confirmed-success recovery.
No mutations retry automatically, and no backend contract or dependency changed.

Node 22.23.5/npm 10.9.8 passed clean npm ci (168 packages), npm ls --all,
npm audit (zero vulnerabilities), Prisma validation/generation, API TypeScript,
33 API unit tests, 103 PostgreSQL integration tests, fresh/upgrade/repeat migrations
and empty schema drift, frontend production build and all 44 Chromium tests.
Total: **180 passed, zero failures/skips**, preserving the 173-test baseline plus
seven review regressions. Final logs are ignored `.local/ux003-dec09-0.log` through
`ux003-dec09-9.log`. Earlier failed runs are superseded, not counted as passes.
The token validator was corrected to the existing 64-hex contract; a test harness
was scoped to API fetches so Next prefetches do not affect pagination assertions.

All seven widths (320/375/390/430/768/1024/1440), native controls, long content and
200% CSS scaling were checked. The 53-image synthetic gallery is
`.local/ux003/review.html`; no screen-reader speech or physical-device claim is made.
Disposable databases were confirmed absent. The stopped local prototype services
were restarted from their existing build/configuration; its clean detached d7e7823
worktree, five migrations, one event, 12 participants, eight RSVPs and 24 votes
remain unchanged. Ports 3000/4100 serve the prototype; tests used 3001/4101.
Generated Next declarations were restored and tsbuildinfo removed after verification.
Changes remain local and uncommitted; PR CI, integration, independent review,
GOS-013/014 operational requirements and formal MVP acceptance remain outstanding.


UX-003 integration confirmed for UX-004: foundation commit
`7aed96f66376b41f68887409b4e790d72c75c73a` and
[push CI 48458871731](https://github.com/olamide87/groupos/actions/runs/48458871731)
passed 33 API, 103 database and 44 Chromium tests (180 total), with zero reported
vulnerabilities. Actual checkout/test job logs were read. This supersedes earlier
UX-003 pending-integration notes; no deployment or production acceptance is implied.

UX-004 local verification (reviewed 2026-12-13) passed 33 API, 103 PostgreSQL,
15 presentation model and 50 Chromium tests, 201 total with zero failures or skips.
The final production build and browser run include the adaptive summary layout
verified at 200% CSS scaling. See [Action Center evidence](action-center.md).
The audit reported zero vulnerabilities. GOS-013 and GOS-014 remain open.
