// Enum values shared by the DB schema (pgEnum), the API and the UI.

export const RUN_STATUSES = ['queued', 'scheduled', 'running', 'succeeded', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_TRIGGERS = ['user_message', 'schedule'] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export const MESSAGE_ROLES = ['user', 'assistant'] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];

/** Statuses of a run that is in flight (the agent is working right now). */
export const ACTIVE_RUN_STATUSES = ['queued', 'running'] as const satisfies readonly RunStatus[];
export const isActiveRunStatus = (status: RunStatus) =>
  (ACTIVE_RUN_STATUSES as readonly RunStatus[]).includes(status);
