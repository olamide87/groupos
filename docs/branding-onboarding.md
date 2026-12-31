# Branding and onboarding (UX-005)

GroupOS helps organizers turn a group conversation into a plan. The homepage
pairs **Less chasing. More doing.** with **Bring your people, plans and decisions
together in one place.** The three connected points in /group.svg represent people
coordinating a shared plan. The header and favicon reuse the mark. All typography,
colors and controls use the existing design system. The illustrated weekend is
a labeled static example. It issues no requests for group data.

## Organizer path

Start planning and the registration links lead to /account?mode=signup. Sign in
opens /account. Reset fragments take precedence, and authenticated users retain
their existing dashboard link. The organizer signs in after registration. Account
responses, password-manager attributes, cookies, rate limits and CSRF checks retain
their previous behavior. Guests open their own invitation links. They never need
to enter an organizer password or submit an invitation to the landing page.

The dashboard checks the requested offset, page size and event rows before
showing guidance. Only an empty first page with matching metadata establishes
an empty list. This is a current snapshot, not a claim about lifetime activity.
A failed read has an in-place retry so a draft remains mounted. A later empty page
retains previous-page navigation. No browser storage tracks onboarding.

A title suffices with the existing UTC and Draft defaults. Optional dates can
wait until a poll. Saving uses the guarded form, receipt checks and existing
workspace navigation. Organizers explicitly open a draft, create individual
links in People and share them privately. Decisions supports date, budget and
activity polls. Overview and Action Center show progress. No invitations, polls,
reminders or recommendations are generated automatically.

## Reproduce local verification

Use Node 22.23.5 and npm 10.9.8. Set DATABASE_URL and TEST_DATABASE_URL to the
local /groupos_test control database. The runners use disposable databases.
Set GROUPOS_TEST_WEB_PORT=3001 and GROUPOS_TEST_API_PORT=4101 with
GROUPOS_API_ORIGIN=http://127.0.0.1:4101 before building.

~~~sh
npm ci --no-audit --no-fund
npm ls --all
npm audit --json
npm run db:validate -w @groupos/api
npm run db:generate -w @groupos/api
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
npm run test -w @groupos/api
npm run test:db -w @groupos/api
npm run test:model -w @groupos/web
npm run build -w @groupos/web
npm run test:e2e -w @groupos/web
git diff --check
~~~

The ignored gallery at .local/ux005/review.html uses simulated local responses
for matching before and after captures on port 3035. Browser integration tests
exercise real registration, sign-in, event creation, invitation and participant
flows separately. CSS scaling differs from native browser zoom. Physical devices,
screen-reader speech, other browsers and formal WCAG review remain UX-006 work.
No conversion tracking or measured conversion uplift is claimed. GOS-013 and
GOS-014 remain open. No deployment or production acceptance is implied.

## Visual review

The 144 images cover nine states before and after the change at widths 320,
375, 390, 430, 768, 1024 and 1440, plus 200% CSS scaling at 768. They show
the homepage, sign-in, registration, recovery, first event list, event form,
workspace entry, returning list and failed list. Review found crowded columns
at enlarged scale. Container queries now stack the hero and steps and reduce
the number of workspace columns. The mark and subtitle use separate grid cells.
No page overflow or controls below 44 pixels were observed in final measurements
of buttons, navigation links, inputs and selects on those screens.

The original list retry reloaded the page, which could lose a draft. The retry
now repeats only the list read. Regression coverage includes retaining typed
details, rejecting incomplete list metadata, distinguishing later empty pages,
signup from the landing page, keyboard navigation and reconciling a lost create
response after one persisted draft. No test sends participant messages.

## Local evidence

On foundation 57ce810, 33 API tests, 103 PostgreSQL tests, 15 presentation model
tests and 54 Chromium tests passed (205 total, zero failures and skips).
Clean install, dependency graph, audit (zero reported vulnerabilities), Prisma
validation and generation, fresh and populated migrations, repeat deployment,
empty schema drift, both TypeScript checks and the production build passed.
The final browser run used one worker with no filtering or retries. UX-005
remains local and awaits engineering review and remote CI.
## Attendance review

The synthetic workspace preview now matches the API's YES, MAYBE, NO and pending
keys. The regenerated after-entry-390.png shows four authoritative zeros for the
empty fixture. No application rendering or fallback changed. Two focused Chromium
tests passed against disposable PostgreSQL, including a new 390px regression
comparing the API and visible counts for empty and populated events (1 going,
2 maybe, 3 declined, 4 outstanding). This focused run supplements the previous
205-test run. The expanded suite has not been run in full.

## Deferred to UX-006

- Progressively disclose optional event creation fields.
- Support local-time scheduling with correct UTC conversion.
- Simplify time-zone presentation and tighten mobile spacing.
- Validate on physical devices and across browsers.
