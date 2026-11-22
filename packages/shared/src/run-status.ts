export const RUN_STATUSES = ['queued', 'scheduled', 'running', 'succeeded', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_TRIGGERS = ['user_message', 'schedule'] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export const MESSAGE_ROLES = ['user', 'assistant'] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];

export const ACTIVE_RUN_STATUSES = ['queued', 'running'] as const satisfies readonly RunStatus[];
export const isActiveRunStatus = (status: RunStatus) =>
  (ACTIVE_RUN_STATUSES as readonly RunStatus[]).includes(status);

export const RUN_ERROR_CODES = [
  'MODEL_ERROR',
  'RATE_LIMITED',
  'TIMEOUT',
  'STEP_LIMIT',
  'INTERRUPTED',
] as const;
export type RunErrorCode = (typeof RUN_ERROR_CODES)[number];

export const isFinishedRunStatus = (status: RunStatus) =>
  status === 'succeeded' || status === 'failed';
