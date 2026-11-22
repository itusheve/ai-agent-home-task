import { createGoogle } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';
import type { Env } from '../config/env.ts';
import type { SearchProvider } from './search/search-provider.ts';
import { createTavilySearch } from './search/tavily.ts';

/** External services the agent depends on. Built once here; tests inject doubles instead. */
export interface Providers {
  model: LanguageModel;
  search: SearchProvider;
}

type ProviderEnv = Pick<Env, 'GOOGLE_GENERATIVE_AI_API_KEY' | 'TAVILY_API_KEY' | 'GEMINI_MODEL'>;

export function createProviders(env: ProviderEnv): Providers {
  const missing = (['GOOGLE_GENERATIVE_AI_API_KEY', 'TAVILY_API_KEY'] as const).filter(
    (key) => !env[key],
  );
  const googleKey = env.GOOGLE_GENERATIVE_AI_API_KEY;
  const tavilyKey = env.TAVILY_API_KEY;
  if (!googleKey || !tavilyKey) {
    throw new Error(
      `Missing ${missing.join(' and ')}. Add them to .env.local (see .env.example) to run the agent.`,
    );
  }
  return {
    model: createGoogle({ apiKey: googleKey })(env.GEMINI_MODEL),
    search: createTavilySearch(tavilyKey),
  };
}
