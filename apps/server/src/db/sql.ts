// The only place repositories get raw SQL fragments from. Use the query builder for everything
// else; never build SQL from strings or pass request/model input to `sql.raw`.
import { sql } from 'drizzle-orm';

/** The database clock. Used for every timestamp the DB compares, so app-server clock skew can't matter. */
export const dbNow = () => sql<Date>`now()`;
