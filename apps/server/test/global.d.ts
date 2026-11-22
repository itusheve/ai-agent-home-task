import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';

declare global {
  // Shared between Jest's globalSetup and globalTeardown (same context).
  var __PG_CONTAINER__: StartedPostgreSqlContainer | undefined;
}
