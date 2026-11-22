import { pino } from 'pino';
import type { Env } from './config/env.ts';

export function createLogger(level: Env['LOG_LEVEL']) {
  return pino({
    level,
    redact: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.apiKey',
      '*.password',
      '*.token',
    ],
  });
}
