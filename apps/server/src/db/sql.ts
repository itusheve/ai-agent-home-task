import { type AnyColumn, sql } from 'drizzle-orm';

export const dbNow = () => sql<Date>`now()`;

export const olderThan = (column: AnyColumn, ms: number) =>
  sql`${column} < now() - make_interval(secs => ${ms / 1000})`;
