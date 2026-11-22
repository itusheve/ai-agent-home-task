import { generateText, isStepCount, type LanguageModel, type ModelMessage, type ToolSet } from 'ai';
import { StepLimitError } from './errors.ts';

/** Per model call. Bounds cost and latency even if the model rambles. */
const MAX_OUTPUT_TOKENS = 2048;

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
  /** Observability hook: called with the tool name only (inputs may contain user data). */
  onToolCall: (toolName: string) => void;
}

/**
 * One bounded agent loop: at most `maxSteps` model calls (which also bounds tool calls), a cap on
 * output tokens per call, a hard overall timeout and a single provider retry. Every path either
 * returns an answer or throws; it never loops.
 */
export async function runAgent({
  model,
  instructions,
  messages,
  tools,
  limits,
  onToolCall,
}: RunAgentInput) {
  const result = await generateText({
    model,
    instructions,
    messages,
    tools,
    stopWhen: isStepCount(limits.maxSteps),
    abortSignal: AbortSignal.timeout(limits.timeoutMs),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    maxRetries: 1,
    onToolExecutionStart: ({ toolCall }) => {
      onToolCall(toolCall.toolName);
    },
  });
  const text = result.text.trim();
  if (!text) throw new StepLimitError();
  return {
    text,
    steps: result.steps.length,
    usage: {
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    },
  };
}
