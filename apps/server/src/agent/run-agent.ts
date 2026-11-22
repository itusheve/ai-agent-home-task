import { generateText, isStepCount, type LanguageModel, type ModelMessage, type ToolSet } from 'ai';
import { StepLimitError } from './errors.ts';

export interface AgentLimits {
  maxSteps: number;
  timeoutMs: number;
}

interface RunAgentInput {
  model: LanguageModel;
  instructions: string;
  messages: ModelMessage[];
  tools: ToolSet;
  limits: AgentLimits;
}

/**
 * One bounded agent loop: at most `maxSteps` model calls, a hard overall timeout, and a single
 * provider retry. Throws instead of looping when no final answer is produced.
 */
export async function runAgent({ model, instructions, messages, tools, limits }: RunAgentInput) {
  const result = await generateText({
    model,
    instructions,
    messages,
    tools,
    stopWhen: isStepCount(limits.maxSteps),
    abortSignal: AbortSignal.timeout(limits.timeoutMs),
    maxRetries: 1,
  });
  const text = result.text.trim();
  if (!text) throw new StepLimitError();
  return { text };
}
