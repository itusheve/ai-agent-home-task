import { afterAll, afterEach, beforeAll } from '@jest/globals';
import { createTestApp, type TestApp, type TestAppOptions } from './test-app.ts';

export function useSuiteApp(options: TestAppOptions = {}): TestApp {
  let current: TestApp | undefined;
  beforeAll(async () => {
    current = await createTestApp(options);
  });
  afterAll(async () => {
    await current?.close();
  });
  const get = () => {
    if (!current) throw new Error('useSuiteApp: the app is only available inside tests and hooks');
    return current;
  };
  return {
    get app() {
      return get().app;
    },
    get database() {
      return get().database;
    },
    get databaseUrl() {
      return get().databaseUrl;
    },
    get queue() {
      return get().queue;
    },
    get readiness() {
      return get().readiness;
    },
    close: () => get().close(),
  };
}

export function useAppsPerTest() {
  const started: TestApp[] = [];
  afterEach(async () => {
    await Promise.all(started.splice(0).map((app) => app.close()));
  });
  return async (options: TestAppOptions = {}) => {
    const app = await createTestApp(options);
    started.push(app);
    return app;
  };
}
