export interface TopicClassification {
  readonly system: boolean;
  readonly routing: boolean;
  readonly coordination?: boolean;
  readonly operator?: boolean;
}

/**
 * Single source of truth for non-user journal topics and their classification.
 * Every harness-written `appendEvent` topic must be registered here (or match
 * `SYSTEM_TOPIC_PREFIXES`) so system filtering (`coreSystemTopic`,
 * `isSystemEvent`) and topology routing (`routingTopic`) cannot drift.
 */
export const JOURNAL_TOPICS = {
  "loop.start": { system: true, routing: true },
  "loop.complete": { system: true, routing: false },
  "loop.stop": { system: true, routing: false },
  "loop.resume": { system: true, routing: false },

  "iteration.start": { system: true, routing: false },
  "iteration.finish": { system: true, routing: false },
  "backend.start": { system: true, routing: false },
  "backend.finish": { system: true, routing: false },
  "backend.usage": { system: true, routing: false },
  "backend.transient": { system: true, routing: false },

  "routing.jev.selected": { system: true, routing: false },
  "event.invalid": { system: true, routing: false },
  "task.gate": { system: true, routing: false },

  "hook.output": { system: true, routing: false },
  "hook.suspend": { system: true, routing: false },

  "wait.request": { system: false, routing: false },
  "wait.open": { system: true, routing: false },
  "wait.close": { system: true, routing: false },

  "human.ask": { system: false, routing: false },
  "ask.pending": { system: true, routing: false },
  "ask.answered": { system: true, routing: false },
  "ask.timeout": { system: true, routing: false },

  "operator.guidance": { system: false, routing: false, operator: true },
  "operator.guidance.consumed": {
    system: true,
    routing: false,
    operator: true,
  },

  "policy.file_modification_violation": { system: true, routing: false },
  "policy.frozen_path_violation": { system: true, routing: false },

  "completion.provisional": { system: true, routing: false },
  "completion.accepted": { system: true, routing: false },
  "completion.held": { system: true, routing: false },
  "acceptance.start": { system: true, routing: false },
  "acceptance.command": { system: true, routing: false },
  "acceptance.result": { system: true, routing: false },
  "acceptance.contract": { system: true, routing: false },
  "acceptance.criterion": { system: true, routing: false },
  "acceptance.intent_result": { system: true, routing: false },
  "postcondition.start": { system: true, routing: false },
  "postcondition.result": { system: true, routing: false },
  "postfire.verify": { system: true, routing: false },
  "tamper.result": { system: true, routing: false },
  "premature.rearm": { system: true, routing: false },
  "progress.metric": { system: true, routing: false },

  "review.start": { system: true, routing: false },
  "review.finish": { system: true, routing: false },
  "review.verdict": { system: true, routing: false },
  "review.redirect": { system: true, routing: false },
  "review.exit": { system: true, routing: false },
  "review.takeover": { system: true, routing: false },
  "review.quarantine": { system: true, routing: false },
  "review.unknown": { system: true, routing: false },
  "review.preset.rollback": { system: true, routing: false },

  "stage.start": { system: true, routing: false },
  "stage.join": { system: true, routing: false },
  "stage.branch.start": { system: true, routing: false },
  "stage.branch.finish": { system: true, routing: false },
  "notify.sent": { system: true, routing: false },
  "notify.failed": { system: true, routing: false },

  "issue.discovered": { system: false, routing: false, coordination: true },
  "issue.resolved": { system: false, routing: false, coordination: true },
  "slice.started": { system: false, routing: false, coordination: true },
  "slice.verified": { system: false, routing: false, coordination: true },
  "slice.committed": { system: false, routing: false, coordination: true },
  "context.archived": { system: false, routing: false, coordination: true },
  "chain.spawn": { system: false, routing: false, coordination: true },
} as const satisfies Record<string, TopicClassification>;

export type CatalogTopic = keyof typeof JOURNAL_TOPICS;

export const SYSTEM_TOPIC_PREFIXES = ["wave."] as const;

function lookupTopic(topic: string): TopicClassification | undefined {
  if (!Object.hasOwn(JOURNAL_TOPICS, topic)) return undefined;
  return JOURNAL_TOPICS[topic as CatalogTopic];
}

export function isKnownCatalogTopic(topic: string): boolean {
  if (SYSTEM_TOPIC_PREFIXES.some((prefix) => topic.startsWith(prefix))) {
    return true;
  }
  return lookupTopic(topic) !== undefined;
}

export function isCoreSystemTopic(topic: string): boolean {
  if (SYSTEM_TOPIC_PREFIXES.some((prefix) => topic.startsWith(prefix))) {
    return true;
  }
  return lookupTopic(topic)?.system === true;
}

export function isCoordinationTopic(topic: string): boolean {
  return lookupTopic(topic)?.coordination === true;
}

export function isOperatorTopic(topic: string): boolean {
  return lookupTopic(topic)?.operator === true;
}

export function isRoutingTopic(topic: string): boolean {
  if (!topic) return false;
  if (SYSTEM_TOPIC_PREFIXES.some((prefix) => topic.startsWith(prefix))) {
    return false;
  }
  const entry = lookupTopic(topic);
  return entry ? entry.routing : true;
}
