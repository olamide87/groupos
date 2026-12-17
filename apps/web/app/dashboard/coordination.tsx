'use client';

import { useEffect, useState } from 'react';
import { Feedback } from '../components/ui';
import { api, messageOf } from './api';
import {
  buildActionCenter,
  isEvaluation,
  ballotParticipation,
  priorityLabel,
  type Evaluation,
  type PresentedInsight,
} from './action-center-model';

const categoryLabels = {
  attendance: 'Attendance',
  invitations: 'Invitations',
  decisions: 'Decisions',
  participation: 'Participation',
  other: 'Coordination',
};

function readableTime(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date) + ' UTC';
}

function IssueDetails({
  item,
  select,
}: {
  item: PresentedInsight;
  select: (section: string) => void;
}) {
  const { insight, nextStep } = item;
  const participation = ballotParticipation(insight);

  return (
    <div className="ac-issue">
      {insight.evidence.pollQuestion && (
        <h5 className="ac-poll-title">
          {insight.evidence.pollQuestion}
        </h5>
      )}

      <p>{insight.reason}</p>

      {participation && (
        <div className="ac-participation">
          <div className="ac-participation-label">
            <span>
              {participation.responded} of {participation.eligible}
              {' eligible participants responded'}
            </span>
            <strong>{participation.percent}% (rounded down)</strong>
          </div>

          <progress
            className="ac-progress"
            value={participation.responded}
            max={participation.eligible}
            aria-label={
              `Ballot participation: ${
                insight.evidence.pollQuestion ?? insight.title
              }`
            }
          />

          <p className="muted">
            {participation.outstanding} outstanding ballot
            {participation.outstanding === 1 ? '' : 's'}
          </p>
        </div>
      )}

      <p className="ac-next-step">
        <strong>Next step: </strong>{nextStep}
      </p>

      <button
        type="button"
        className="ac-action"
        onClick={() => select(insight.action.section)}
      >
        {insight.action.label}
      </button>

      <details className="ac-evidence">
        <summary>View supporting evidence</summary>

        <p className="muted">
          Rule {insight.rule} - {insight.title}
        </p>

        {insight.evidence.affected !== undefined && (
          <p>Affected participants: {insight.evidence.affected}</p>
        )}

        {insight.evidence.thresholdPercent !== undefined && (
          <p>
            Participation threshold:
            {' '}{insight.evidence.thresholdPercent}%
          </p>
        )}

        {insight.evidence.deadline && (
          <p>
            Deadline: {readableTime(insight.evidence.deadline)}
          </p>
        )}

        {insight.evidence.startsAt && (
          <p>
            Event starts: {readableTime(insight.evidence.startsAt)}
          </p>
        )}

        {!!insight.evidence.options?.length && (
          <ul className="ac-option-evidence">
            {insight.evidence.options.map(option => (
              <li key={option.id}>
                {option.label}: {option.count} selection
                {option.count === 1 ? '' : 's'}
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}

export default function Coordination({
  eventId,
  revision,
  select,
}: {
  eventId: string;
  revision: number;
  select: (section: string) => void;
}) {
  const [received, setData] = useState<{ key: string; value: Evaluation } | null>(null);
  const key = `${eventId}:${revision}`;
  const data = received?.key === key ? received.value : null;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;

    setData(null);
    setError('');
    setLoading(true);

    api<Evaluation>(`/events/${eventId}/coordination`)
      .then(result => {
        if (!isEvaluation(result, eventId)) throw new Error('Invalid coordination response. Refresh to try again.');
        if (active) setData({ key, value: result });
      })
      .catch(e => {
        if (active) setError(messageOf(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId, revision, refresh]);

  const model = data ? buildActionCenter(data.insights) : null;

  return (
    <section
      className="panel coordination-workspace ac-workspace"
      aria-label="Coordination Action Center"
    >
      <div className="heading ac-heading">
        <div>
          <h3>Coordination insights</h3>
          <p>Know what needs your attention and what to do next.</p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => {
            setData(null);
            setError('');
            setLoading(true);
            setRefresh(v => v + 1);
          }}
        >
          Refresh coordination
        </button>
      </div>

      {loading && (
        <p role="status">Evaluating coordination...</p>
      )}

      <Feedback tone="error">
        {error
          ? `Unable to evaluate coordination: ${error} Previous suggestions have been cleared.`
          : ''}
      </Feedback>

      {!loading && data && model && (
        <>
          <div className="ac-summary">
            <div className="ac-stat">
              <strong>{model.priorityCount}</strong>
              <span>Priorities</span>
            </div>

            <div className="ac-stat">
              <strong>{model.highPriorityCount}</strong>
              <span>High priority</span>
            </div>

            <div className="ac-stat">
              <strong>{model.issueCount}</strong>
              <span>Total issues</span>
            </div>
          </div>

          <p role="status" className="ac-status">
            {model.issueCount} active coordination issue
            {model.issueCount === 1 ? '' : 's'}
            {' across '}{model.priorityCount} priorit
            {model.priorityCount === 1 ? 'y' : 'ies'}.
          </p>

          <p className="muted">
            Last successful evaluation:{' '}
            <time dateTime={data.evaluatedAt}>
              {readableTime(data.evaluatedAt)}
            </time>
          </p>

          {!model.issueCount && (
            <div className="ac-empty">
              <h4>No priorities right now</h4>
              <p>
                No actionable issues found under the current rules.
              </p>
            </div>
          )}

          <div className="ac-priorities">
            {model.priorities.map(group => (
              <article
                className="panel ac-priority"
                key={group.id}
                data-severity={group.severity.toLowerCase()}
                aria-label={
                  group.items.length === 1
                    ? group.items[0].insight.title
                    : group.title
                }
              >
                <div className="ac-priority-meta">
                  <span className="ac-severity">
                    {priorityLabel(group.severity)}
                  </span>
                  <span>{categoryLabels[group.category]}</span>
                </div>

                <h4>{group.title}</h4>

                {group.items.length > 1 && (
                  <p className="muted">
                    {group.items.length} polls need more responses.
                  </p>
                )}

                {group.items.map(item => (
                  <IssueDetails
                    key={item.insight.id}
                    item={item}
                    select={select}
                  />
                ))}
              </article>
            ))}
          </div>
        </>
      )}

      <p className="muted ac-control-note">
        You remain in control. No messages or changes are sent automatically.
      </p>
    </section>
  );
}
