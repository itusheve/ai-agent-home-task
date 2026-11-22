// Enum values shared by the DB schema (pgEnum), the API and the UI.

export const RUN_STATUSES = ['queued', 'scheduled', 'running', 'succeeded', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_TRIGGERS = ['user_message', 'schedule'] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export const MESSAGE_ROLES = ['user', 'assistant'] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];
