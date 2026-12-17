export type Severity = 'HIGH' | 'MEDIUM' | 'LOW';

export type Insight = {
  id: string;
  rule: string;
  ruleVersion: number;
  eventId: string;
  pollId?: string;
  severity: Severity;
  title: string;
  reason: string;
  evidence: {
    affected?: number;
    eligible?: number;
    responded?: number;
    thresholdPercent?: number;
    pollQuestion?: string;
    deadline?: string;
    startsAt?: string;
    options?: {
      id: string;
      label: string;
      count: number;
      amountMinor: number | null;
      currency: string | null;
    }[];
  };
  participantIds: string[];
  action: {
    label: string;
    section: 'participants' | 'polls';
  };
  evaluatedAt: string;
};

export type Evaluation = {
  eventId: string;
  evaluatedAt: string;
  insights: Insight[];
};

type Category =
  | 'attendance'
  | 'invitations'
  | 'decisions'
  | 'participation'
  | 'other';

type RulePresentation = {
  title: string;
  category: Category;
  nextStep: string;
};

const presentations: Record<string, RulePresentation> = {
  R01: {
    title: 'Collect remaining RSVPs',
    category: 'attendance',
    nextStep: 'Review participants who have not responded.',
  },
  R02: {
    title: 'Check participant invitations',
    category: 'invitations',
    nextStep: 'Review invitation access before requesting responses.',
  },
  R03: {
    title: 'Confirm attendance soon',
    category: 'attendance',
    nextStep: 'Review outstanding RSVPs before the event begins.',
  },
  R04: {
    title: 'Find a date that works',
    category: 'decisions',
    nextStep: 'Review submitted availability and consider alternative dates.',
  },
  R05: {
    title: 'Resolve budget preferences',
    category: 'decisions',
    nextStep: 'Review the leading budget options with your group.',
  },
  R06: {
    title: 'Break the activity tie',
    category: 'decisions',
    nextStep: 'Review the tied activity options before deciding.',
  },
  R07: {
    title: 'Collect outstanding votes',
    category: 'participation',
    nextStep: 'Review outstanding ballots for this poll.',
  },
  R08: {
    title: 'Review expired poll',
    category: 'decisions',
    nextStep: 'Review the results and explicitly close or cancel the poll.',
  },
};

export type PresentedInsight = {
  insight: Insight;
  title: string;
  category: Category;
  nextStep: string;
};

export type PriorityGroup = {
  id: string;
  title: string;
  severity: Severity;
  category: Category;
  items: PresentedInsight[];
};

const severityRank: Record<Severity, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function priorityLabel(severity: Severity): string {
  switch (severity) {
    case 'HIGH': return 'High priority';
    case 'MEDIUM': return 'Needs attention';
    case 'LOW': return 'Worth reviewing';
    default: return 'Review required';
  }
}

export function presentInsight(insight: Insight): PresentedInsight {
  const presentation = Object.prototype.hasOwnProperty.call(
    presentations, insight.rule
  ) ? presentations[insight.rule] : undefined;

  return {
    insight,
    title: presentation?.title ?? insight.title,
    category: presentation?.category ?? 'other',
    nextStep: presentation?.nextStep ?? insight.action.label,
  };
}

export function buildActionCenter(insights: readonly Insight[]) {
  const groups = new Map<string, PriorityGroup>();

  for (const insight of insights) {
    const item = presentInsight(insight);
    const id = insight.rule === 'R07'
      ? `participation:${insight.eventId}`
      : `insight:${insight.id}`;

    const existing = groups.get(id);

    if (existing) {
      existing.items.push(item);

      if (severityRank[insight.severity] <
          severityRank[existing.severity]) {
        existing.severity = insight.severity;
      }
    } else {
      groups.set(id, {
        id,
        title: item.title,
        severity: insight.severity,
        category: item.category,
        items: [item],
      });
    }
  }

  const priorities = [...groups.values()].map(group => ({
    ...group,
    items: [...group.items].sort((a, b) =>
      severityRank[a.insight.severity] -
      severityRank[b.insight.severity] ||
      compareText(a.insight.id, b.insight.id)
    ),
  })).sort((a, b) =>
    severityRank[a.severity] - severityRank[b.severity] ||
    compareText(a.items[0].insight.id, b.items[0].insight.id)
  );

  return {
    priorities,
    priorityCount: priorities.length,
    issueCount: insights.length,
    highPriorityCount: priorities.filter(
      group => group.severity === 'HIGH'
    ).length,
  };
}

export function ballotParticipation(insight: Insight) {
  if (!['R04', 'R05', 'R06', 'R07', 'R08'].includes(insight.rule) || !insight.pollId) return null;
  const { responded, eligible } = insight.evidence;

  if (
    typeof responded !== 'number' ||
    typeof eligible !== 'number' ||
    !Number.isSafeInteger(responded) ||
    !Number.isSafeInteger(eligible) ||
    eligible <= 0 ||
    responded < 0 ||
    responded > eligible
  ) {
    return null;
  }

  return {
    responded,
    eligible,
    outstanding: eligible - responded,
    percent: Math.floor(responded * 1000 / eligible) / 10,
  };
}

// Reject malformed reads rather than presenting an empty or partially actionable result.
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const timestamp = (v: unknown) => text(v) && Number.isFinite(Date.parse(v));
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
export function isEvaluation(v: unknown, eventId: string): v is Evaluation {
  if (!object(v) || v.eventId !== eventId || !timestamp(v.evaluatedAt) || !Array.isArray(v.insights) || v.insights.length > 500) return false;
  return new Set(v.insights.map(i => object(i) ? i.id : null)).size === v.insights.length && v.insights.every(i => {
    if (!object(i) || i.eventId !== eventId || !text(i.id) || !text(i.rule) || !count(i.ruleVersion) || !['HIGH','MEDIUM','LOW'].includes(String(i.severity))
      || !text(i.title) || !text(i.reason) || !timestamp(i.evaluatedAt) || (i.pollId !== undefined && !text(i.pollId))
      || !Array.isArray(i.participantIds) || !i.participantIds.every(text) || !object(i.action) || !text(i.action.label)
      || !['participants','polls'].includes(String(i.action.section)) || !object(i.evidence)) return false;
    const e = i.evidence;
    if (['affected','eligible','responded'].some(k => e[k] !== undefined && !count(e[k]))) return false;
    if ((e.eligible === undefined) !== (e.responded === undefined) || (typeof e.responded === 'number' && typeof e.eligible === 'number' && e.responded > e.eligible)) return false;
    if (e.thresholdPercent !== undefined && (typeof e.thresholdPercent !== 'number' || !Number.isFinite(e.thresholdPercent) || e.thresholdPercent < 0 || e.thresholdPercent > 100)) return false;
    if (e.pollQuestion !== undefined && !text(e.pollQuestion)) return false;
    if (['deadline','startsAt'].some(k => e[k] !== undefined && !timestamp(e[k]))) return false;
    return e.options === undefined || (Array.isArray(e.options) && e.options.every(o => object(o) && text(o.id) && text(o.label) && count(o.count)
      && (o.amountMinor === null || count(o.amountMinor)) && (o.currency === null || text(o.currency))));
  });
}
