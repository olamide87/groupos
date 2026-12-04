# GroupOS standalone architecture

GroupOS is independent of AgentBook. No AgentBook services, accounts, or credentials are required.

## MVP domains

- **Identity:** organizer password authentication, revocable sessions and recovery outbox; single-use invitation exchange and event-scoped participant sessions
- **Events:** organizer-owned event creation, listing, viewing, editing and cancellation API; see [event contracts](events.md)
- **Participation:** [secure invitations](invitations.md), participant event views, [versioned RSVP/history and organizer summaries](rsvps.md)
- **Decisions:** [date/time availability, budget and activity polls](polls.md), organizer lifecycle/results APIs and participant voting UI
- **Coordination Intelligence:** read-time deterministic rules with an injected timestamp, a read-only consistent database snapshot, owner-only serialization and a dashboard action center; see [coordination](coordination.md). Organizer-reviewed recommendations reuse this evidence through a minimized provider boundary; see [recommendations](recommendations.md). Outreach remains unimplemented.
- **Notifications:** email opt-in first; SMS later (to implement)

## Initial code structure

- `apps/api`: Express and TypeScript REST API; health endpoint implemented
- `apps/web`: Next.js and React frontend; landing, organizer account and invitation acceptance pages
- PostgreSQL/Prisma schema, versioned migrations and a managed API client provide the persistence foundation; see [database design](database.md).
- Organizer authentication and an explicit recovery delivery command are implemented; see [authentication](authentication.md). Event CRUD is available through the [organizer API](events.md). [Invitation exchange and participant event reads](invitations.md), RSVP writes/history, organizer response summaries and participant polls are implemented. The [organizer dashboard](dashboard.md) consumes these APIs through the same-origin proxy. General background jobs and real AI provider integration remain planned; the recommendation boundary currently supplies a labeled deterministic local-test provider.

## Security principles

Invitation tokens must be unguessable, expiring, and revocable. Organizer authorization must be enforced server-side. Do not expose participant contact information to other participants. Require consent for outbound messaging. Keep AI-generated suggestions separate from automated sending.

The organizer dashboard is a presentation layer over these APIs. Failed refreshes
remove stale actionable data; authentication expiry clears private views. Invitation
secrets remain transient and are invalidated against refreshed metadata. Browser
tests use loopback-only services, synthetic accounts and disposable PostgreSQL.

Dependency security and toolchain constraints are tracked in the
[GOS-013 review](dependency-security.md). CI verifies the full dependency graph
and npm audit in addition to functional checks; a green audit does not establish
production operational readiness.

GOS-010 adds evidence-fingerprinted, versioned recommendation decisions and an event
generation lease. Provider calls occur outside transactions; final writes use the
shared event lock and transactional audit. Approval never executes an action.


## Shared frontend foundation (UX-001)

The root layout imports centralized CSS design tokens and native-control defaults.
Typed primitives in `apps/web/app/components/ui.tsx` provide buttons, fields,
feedback, cards, badges, headings, containers and the application header/navigation.
Account, participant and representative organizer views reuse them; dashboard CSS
retains only page composition. See [design system](design-system.md). Existing
client state, requests, server authorization and invitation boundaries are unchanged.
No new dependency, database change or live provider is introduced.
