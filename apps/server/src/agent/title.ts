import { generateText, type LanguageModel } from 'ai';
import { TITLE_INSTRUCTIONS } from './prompts.ts';

const TITLE_MAX_CHARS = 60;
const TITLE_TIMEOUT_MS = 15_000;

function sanitizeTitle(raw: string): string {
  const oneLine = raw.replace(/\s+/g, ' ').trim();
  const unquoted = oneLine.replace(/^["'`*#\s]+|["'`*.\s]+$/g, '');
  return unquoted.length > TITLE_MAX_CHARS
    ? `${unquoted.slice(0, TITLE_MAX_CHARS - 1).trimEnd()}…`
    : unquoted;
}

export const fallbackTitle = (firstMessage: string) => sanitizeTitle(firstMessage) || 'New chat';

export async function generateTitle(model: LanguageModel, firstMessage: string): Promise<string> {
  const { text } = await generateText({
    model,
    instructions: TITLE_INSTRUCTIONS,
    prompt: firstMessage,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(TITLE_TIMEOUT_MS),
  });
  const title = sanitizeTitle(text);
  if (!title) throw new Error('Model returned an empty title');
  return title;
}
