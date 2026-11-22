// The only place repositories get raw SQL fragments from. Use the query builder for everything
// else; never build SQL from strings or pass request/model input to `sql.raw`.
import { type AnyColumn, sql } from 'drizzle-orm';

/** The database clock. Used for every timestamp the DB compares, so app-server clock skew can't matter. */
export const dbNow = () => sql<Date>`now()`;

/** `column < now() - ms`: true once a timestamp is more than `ms` in the past (leases, grace periods). */
export const olderThan = (column: AnyColumn, ms: number) =>
  sql`${column} < now() - make_interval(secs => ${ms / 1000})`;
