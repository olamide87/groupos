import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildActionCenter,
  presentInsight,
  priorityLabel,
  ballotParticipation,
  isEvaluation,
  type Insight,
} from '../app/dashboard/action-center-model';

function insight(
  rule: string,
  overrides: Partial<Insight> = {}
): Insight {
  return {
    id: `event-1:${rule}:v1:event`,
    rule,
    ...(['R04','R05','R06','R07','R08'].includes(rule) ? { pollId: 'poll-1' } : {}),
    ruleVersion: 1,
    eventId: 'event-1',
    severity: 'MEDIUM',
    title: `Original ${rule} title`,
    reason: `Original ${rule} evidence`,
    evidence: { affected: 4 },
    participantIds: ['participant-1'],
    action: {
      label: 'Review participants',
      section: 'participants',
    },
    evaluatedAt: '2026-12-09T12:00:00.000Z',
    ...overrides,
  };
}

test('empty evaluation has no priorities', () => {
  assert.deepEqual(buildActionCenter([]), {
    priorities: [],
    priorityCount: 0,
    issueCount: 0,
    highPriorityCount: 0,
  });
});

test('all eight rules have organizer-friendly titles', () => {
  const expected = {
    R01: 'Collect remaining RSVPs',
    R02: 'Check participant invitations',
    R03: 'Confirm attendance soon',
    R04: 'Find a date that works',
    R05: 'Resolve budget preferences',
    R06: 'Break the activity tie',
    R07: 'Collect outstanding votes',
    R08: 'Review expired poll',
  };

  for (const [rule, title] of Object.entries(expected)) {
    assert.equal(presentInsight(insight(rule)).title, title);
  }
});

test('priorities are sorted by severity', () => {
  const result = buildActionCenter([
    insight('R01', { severity: 'LOW' }),
    insight('R04', { severity: 'MEDIUM' }),
    insight('R03', { severity: 'HIGH' }),
  ]);

  assert.deepEqual(
    result.priorities.map(p => p.severity),
    ['HIGH', 'MEDIUM', 'LOW']
  );

  assert.equal(result.highPriorityCount, 1);
});

test('R07 warnings group without losing issues', () => {
  const result = buildActionCenter([
    insight('R07', {
      id: 'participation-date',
      pollId: 'date-poll',
    }),
    insight('R07', {
      id: 'participation-budget',
      pollId: 'budget-poll',
    }),
    insight('R07', {
      id: 'participation-activity',
      pollId: 'activity-poll',
    }),
    insight('R04'),
  ]);

  assert.equal(result.issueCount, 4);
  assert.equal(result.priorityCount, 2);

  const group = result.priorities.find(
    p => p.category === 'participation'
  );

  assert.ok(group);
  assert.equal(group.items.length, 3);

  assert.deepEqual(
    group.items.map(i => i.insight.pollId).sort(),
    ['activity-poll', 'budget-poll', 'date-poll']
  );
});

test('original evidence and actions remain intact', () => {
  const original = insight('R07', {
    evidence: {
      eligible: 12,
      responded: 5,
      pollQuestion: 'Choose a weekend',
      thresholdPercent: 70,
    },
    action: {
      label: 'Review outstanding ballots',
      section: 'polls',
    },
  });

  const result = buildActionCenter([original]);
  const retained = result.priorities[0].items[0].insight;

  assert.strictEqual(retained, original);
  assert.deepEqual(retained.evidence, original.evidence);
  assert.deepEqual(retained.action, original.action);
});

test('participation warnings from different events stay separate', () => {
  const result = buildActionCenter([
    insight('R07', {
      id: 'event-1:R07:poll-1',
      eventId: 'event-1',
    }),
    insight('R07', {
      id: 'event-2:R07:poll-2',
      eventId: 'event-2',
    }),
  ]);

  assert.equal(result.priorityCount, 2);
});

test('unknown rules retain original title and action', () => {
  for (const rule of ['R99', 'constructor', '__proto__']) {
    const original = insight(rule);
    const result = presentInsight(original);

    assert.equal(result.title, original.title);
    assert.equal(result.category, 'other');
    assert.equal(result.nextStep, original.action.label);
  }
});

test('participation calculates ballot completion accurately', () => {
  const result = ballotParticipation(
    insight('R07', {
      evidence: { eligible: 12, responded: 8 },
    })
  );

  assert.deepEqual(result, {
    eligible: 12,
    responded: 8,
    outstanding: 4,
    percent: 66.6,
  });
});

test('invalid participation does not produce a percentage', () => {
  const invalid = [
    {},
    { eligible: 0, responded: 0 },
    { eligible: 12, responded: 13 },
    { eligible: 12, responded: -1 },
    { eligible: 12, responded: 2.5 },
    { eligible: Infinity, responded: 2 },
    { eligible: 12, responded: NaN },
  ];

  for (const evidence of invalid) {
    assert.equal(
      ballotParticipation(insight('R07', { evidence })),
      null
    );
  }
});

test('priority ordering is deterministic', () => {
  const inputs = [
    insight('R05'),
    insight('R04'),
    insight('R06'),
    insight('R07', { id: 'poll-b' }),
    insight('R07', { id: 'poll-a' }),
  ];

  assert.deepEqual(
    buildActionCenter(inputs),
    buildActionCenter([...inputs].reverse())
  );
});

test('building priorities does not mutate inputs', () => {
  const inputs = [
    insight('R07', { id: 'poll-b' }),
    insight('R07', { id: 'poll-a' }),
    insight('R03', { severity: 'HIGH' }),
  ];

  const before = structuredClone(inputs);

  for (const item of inputs) {
    Object.freeze(item.evidence);
    Object.freeze(item.action);
    Object.freeze(item.participantIds);
    Object.freeze(item);
  }

  Object.freeze(inputs);

  buildActionCenter(inputs);

  assert.deepEqual(inputs, before);
});

test('group severity retains highest urgency', () => {
  const result = buildActionCenter([
    insight('R07', {
      id: 'poll-low',
      severity: 'LOW',
    }),
    insight('R07', {
      id: 'poll-high',
      severity: 'HIGH',
    }),
  ]);

  assert.equal(result.priorityCount, 1);
  assert.equal(result.highPriorityCount, 1);
  assert.equal(result.priorities[0].severity, 'HIGH');
  assert.equal(
    result.priorities[0].items[0].insight.severity,
    'HIGH'
  );

  assert.equal(priorityLabel('HIGH'), 'High priority');
  assert.equal(priorityLabel('MEDIUM'), 'Needs attention');
  assert.equal(priorityLabel('LOW'), 'Worth reviewing');
});


test('participation never rounds up across the rule threshold', () => {
  const result = ballotParticipation(insight('R07', {evidence:{eligible:99,responded:69}}));
  assert.equal(result?.percent,69.6);
  assert.equal(ballotParticipation(insight('R01',{evidence:{eligible:12,responded:8}})),null);
  assert.equal(ballotParticipation(insight('R99',{pollId:'poll',evidence:{eligible:12,responded:8}})),null);
});
test('group ordering uses the original insight key rather than a presentation category', () => {
  const result=buildActionCenter([insight('R08'),insight('R07'),insight('R04')]);
  assert.deepEqual(result.priorities.map(g=>g.items[0].insight.rule),['R04','R07','R08']);
});
test('evaluation reads reject malformed identities, evidence and actions without partial results', () => {
  const valid={eventId:'event-1',evaluatedAt:'2026-12-09T12:00:00Z',insights:[insight('R07')]};
  assert.ok(isEvaluation(valid,'event-1'));
  assert.ok(isEvaluation({...valid,insights:[insight('R99')]},'event-1'));
  for(const item of [null,{...valid,eventId:'other'}, {...valid,insights:[insight('R07',{evidence:{eligible:1,responded:2}})]},
    {...valid,insights:[insight('R07'),insight('R07')]}, {...valid,insights:[{...insight('R07'),action:{label:'Unsafe',section:'other'}}]}])
    assert.equal(isEvaluation(item,'event-1'),false);
});
