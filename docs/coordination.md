# Deterministic coordination (GOS-009)

The organizer's Coordination Action Center derives suggestions at read time. It
does not write Recommendation records, send messages, reissue links, close polls,
or call an AI service. Suggestions require organizer judgment.

## Architecture and contract

`GET /api/v1/events/:eventId/coordination` requires a live organizer session and
event ownership; non-owned/missing events return 404, unauthenticated requests
return 401. Participant sessions grant no access. Query parameters are rejected.
Responses are `Cache-Control: no-store`:

```text
{ eventId, evaluatedAt: UTC ISO timestamp, insights: Insight[] }
Insight = { id, rule, ruleVersion: 1, eventId, pollId?, severity,
  title, reason, evidence, participantIds, action: {label, section}, evaluatedAt }
```

The acquisition layer selects only event lifecycle, RSVP, invitation validity,
session expiry, typed poll options and submitted selections. It runs in a read-only
PostgreSQL REPEATABLE READ transaction. No tokens/hashes, email addresses, recovery
data or credentials are selected or serialized. A bounded set of batched queries
replaces per-participant/poll reads. Maximum snapshot: 200 participants, 2,000
historical invitations, 50 polls, 20 options per poll, 10,000 ballots and 200,000
selections. Exceeding a bound returns 422 rather than evaluating incomplete data.
These conservative MVP bounds are not general event capacity limits.

Snapshot assembly groups invitations once by participant ID and groups ballots
and selections by poll ID, then participant ID. Ballot rows establish respondents
before vote selections are appended, preserving explicit empty ballots and legacy
votes without ballot rows. Map insertion order preserves the previous assembly
order. Participants are traversed once; poll options already arrive grouped under
their poll, so additional indexes for those collections are unnecessary. Grouping
is linear in the fetched rows; this does not change rule-evaluation complexity.
All overflow checks still run before assembly, and queries, transaction isolation,
authorization and selected fields are unchanged.

`coordination-engine.ts` is pure: the caller injects an explicit timestamp; rules
do not read clocks or databases. The API adapter serializes its typed results;
the dashboard displays results without implementing rules. IDs are
`eventId:rule:v1:pollId-or-event`, stable while that rule applies. Escalation from
R01 to R03 changes the rule ID. Ordering is HIGH, MEDIUM, LOW, then lexical ID;
participant IDs and option ties are sorted deterministically.

## Eligibility and lifecycle

Only OPEN events generate actions. DRAFT events are preparation, FINALIZED events
are read-only, and CANCELLED events prohibit participation. There is no COMPLETED
enum: an event with endsAt at/before evaluation is treated as ended. A missing end
is unknown, even if its start is in the past. Missing startsAt never implies a date.

An invited participant has at least one invitation record. Poll eligibility
includes invited participants with YES, MAYBE or no RSVP; explicit NO is excluded.
Revocation does not erase historical ballots or remove someone from eligibility:
the organizer may need to restore access. Uninvited legacy participants are excluded.
A usable access path is an unrevoked, unexpired, unaccepted link, or an accepted
unrevoked/unexpired invitation with a live participant session. Any usable
replacement suppresses invitation-attention warnings. Accepted links cannot be
replayed after session expiry; those participants also need invitation review.

## Version 1 rules

| Rule | Trigger and evidence | Priority |
| --- | --- | --- |
| R01 | Invited, missing RSVP and usable access. YES/NO/MAYBE are responses. No overdue claim or assumed invitation delivery. | LOW |
| R02 | Invited, missing RSVP and no usable access, including expiry/revocation or an accepted link with an expired/missing session. Replaces R01/R03 for these participants; the seven-day R03 boundary elevates this same card. | MEDIUM, HIGH within seven days |
| R03 | R01 participants when `now <= startsAt <= now + 7 days`, inclusive in UTC. Replaces R01. | HIGH |
| R04 | At least two eligible submitted DATE ballots and no option selected by every respondent. An empty ballot is explicit none-available; missing ballots are unknown. | MEDIUM |
| R05 | At least two eligible BUDGET ballots, two positively supported leaders, and their count difference is at most 20% of submitted ballots (inclusive). All options must have integer minor-unit amounts and one known currency. This is preference division, not an affordability inference. | MEDIUM |
| R06 | At least two eligible ACTIVITY ballots and two or more leaders tied at a positive vote count. | MEDIUM |
| R07 | OPEN poll aged at least 48 hours, at least one eligible participant, and submitted ballots below 70% of eligible participants. Uses integer comparisons; counts ballots, not selections. | MEDIUM |
| R08 | Persisted OPEN poll with closesAt at/before evaluation. Suggest review, not automatic closure. Suppresses other poll warnings because new voting is already blocked. | MEDIUM |

Closed/cancelled polls emit no actions. Poll conflicts are provisional evidence
among respondents, not a claim about everyone invited. Legacy selections count
as submitted ballots even without a PollBallot record; empty responses require a
PollBallot record. Legacy budget options with missing typed fields remain unknown.
An RSVP participant appears in exactly one of R01/R02/R03. Distinct participation
and preference issues may coexist for a poll.

## Dashboard and limitations

The action center shows priority, counts, reasons, poll context, review actions and
the last successful UTC evaluation time. Actions open existing participant/poll
sections and move keyboard focus there. Refresh coordination retrieves separate
participant-session changes. Observed event/invitation/poll mutations and event
refreshes reevaluate insights. Loading hides old cards; failed evaluation clears
them; session expiry clears all private dashboard state. No polling scheduler runs.

Rules cannot establish message delivery, individual affordability, actual event
completion without an end timestamp, or the preferences of nonrespondents. The
thresholds are explicit product heuristics, not statistical confidence estimates.
Snapshots are consistent but become stale after the response; refresh before acting.
GOS-010 may explain these facts with clearly labeled AI suggestions, without
changing deterministic evidence. GOS-011 must separately enforce opt-in consent
and approval before any outreach. Neither integration is implemented here.

## Verification

Run the root CI-equivalent commands documented in README and deployment.md.
The database runner includes coordination authorization/privacy/read-only/access
fixtures. Pure fixtures cover every rule and threshold. Chromium covers a separate
participant RSVP, organizer refresh, failure/expiry clearing and mobile layout.
All fixtures use disposable local databases and synthetic accounts. Local results
are recorded in BACKLOG.md; passing local tests do not imply deployment or approval.
