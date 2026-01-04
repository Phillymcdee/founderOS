/**
 * Agent Runtime
 *
 * This is the core execution loop for the Founder Agent. It:
 * 1. Builds context from the database
 * 2. Sends the goal to Claude with available tools
 * 3. Executes tool calls and feeds results back
 * 4. Continues until the agent completes or hits limits
 *
 * Key design principles:
 * - The agent reasons about what to do; the runtime just executes
 * - All tool results are logged for auditability
 * - The agent can ask clarifying questions if uncertain
 */

import Anthropic from '@anthropic-ai/sdk';
import { tools, executeTool } from './tools';
import { buildSystemPrompt } from './prompts/system';
import { buildContext } from './memory/context';
import { logEvent } from '@/l0/events';

// Configuration
const DEFAULT_MODEL = 'claude-sonnet-4-20250514';
const MAX_TURNS = 25;
const MAX_TOKENS = 4096;

export interface AgentRunOptions {
  goal: string;
  tenantId: string;
  goalType?: 'discover' | 'evaluate' | 'experiment' | 'summarize' | 'chat';
  maxTurns?: number;
  onToolCall?: (tool: string, input: Record<string, unknown>) => void;
  onThinking?: (thought: string) => void;
  onComplete?: (result: AgentResult) => void;
}

export interface AgentAction {
  tool: string;
  input: Record<string, unknown>;
  result: unknown;
  timestamp: Date;
}

export interface AgentResult {
  success: boolean;
  summary: string;
  actions: AgentAction[];
  reasoning: string[];
  questionsForFounder: string[];
  turnsUsed: number;
  error?: string;
}

/**
 * Run the Founder Agent with a goal
 */
export async function runFounderAgent(
  options: AgentRunOptions
): Promise<AgentResult> {
  const {
    goal,
    tenantId,
    goalType,
    maxTurns = MAX_TURNS,
    onToolCall,
    onThinking
  } = options;

  const flowInstanceId = `agent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Initialize tracking
  const actions: AgentAction[] = [];
  const reasoning: string[] = [];
  const questionsForFounder: string[] = [];

  // Log start
  await logEvent({
    tenantId,
    type: 'AGENT_RUN_STARTED',
    flowInstanceId,
    payload: { goal, goalType }
  });

  try {
    // Initialize Anthropic client
    const client = new Anthropic();

    // Build context and system prompt
    const context = await buildContext(tenantId);
    const systemPrompt = buildSystemPrompt(goalType);

    // Initialize conversation
    const messages: Anthropic.MessageParam[] = [
      {
        role: 'user',
        content: `## Current Context\n\n${context}\n\n---\n\n## Your Goal\n\n${goal}`
      }
    ];

    // Agent loop
    for (let turn = 0; turn < maxTurns; turn++) {
      // Call Claude
      const response = await client.messages.create({
        model: DEFAULT_MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        tools,
        messages
      });

      // Process response content
      const assistantContent: Anthropic.ContentBlock[] = [];
      let hasToolUse = false;

      for (const block of response.content) {
        if (block.type === 'text') {
          reasoning.push(block.text);
          onThinking?.(block.text);
          assistantContent.push(block);

          // Check if this contains a question for founder
          if (
            block.text.toLowerCase().includes('should i') ||
            block.text.toLowerCase().includes('would you prefer') ||
            block.text.toLowerCase().includes('what do you think')
          ) {
            questionsForFounder.push(block.text);
          }
        }

        if (block.type === 'tool_use') {
          hasToolUse = true;
          assistantContent.push(block);

          const toolInput = block.input as Record<string, unknown>;
          onToolCall?.(block.name, toolInput);

          // Execute the tool
          const result = await executeTool(block.name, toolInput, tenantId);

          actions.push({
            tool: block.name,
            input: toolInput,
            result: result.data || result.error,
            timestamp: new Date()
          });

          // Log tool execution
          await logEvent({
            tenantId,
            type: 'AGENT_TOOL_EXECUTED',
            flowInstanceId,
            payload: {
              tool: block.name,
              success: result.success,
              turn
            }
          });

          // Add tool result to conversation
          messages.push({ role: 'assistant', content: assistantContent });
          messages.push({
            role: 'user',
            content: [
              {
                type: 'tool_result',
                tool_use_id: block.id,
                content: JSON.stringify(result)
              }
            ]
          });
        }
      }

      // If no tool use and agent finished, we're done
      if (!hasToolUse && response.stop_reason === 'end_turn') {
        const finalText = response.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('\n');

        const result: AgentResult = {
          success: true,
          summary: finalText,
          actions,
          reasoning,
          questionsForFounder,
          turnsUsed: turn + 1
        };

        // Log completion
        await logEvent({
          tenantId,
          type: 'AGENT_RUN_COMPLETED',
          flowInstanceId,
          payload: {
            success: true,
            turnsUsed: turn + 1,
            actionsCount: actions.length,
            summaryLength: finalText.length
          }
        });

        return result;
      }

      // If we had tool use but didn't add messages yet (only text blocks before tool)
      if (hasToolUse && messages[messages.length - 1].role !== 'user') {
        // Continue to next iteration - messages already added in tool block processing
      }
    }

    // Hit max turns without completing
    const result: AgentResult = {
      success: false,
      summary: 'Agent reached maximum turns without completing the goal.',
      actions,
      reasoning,
      questionsForFounder,
      turnsUsed: maxTurns,
      error: 'max_turns_exceeded'
    };

    await logEvent({
      tenantId,
      type: 'AGENT_RUN_COMPLETED',
      flowInstanceId,
      payload: {
        success: false,
        error: 'max_turns_exceeded',
        turnsUsed: maxTurns,
        actionsCount: actions.length
      }
    });

    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    await logEvent({
      tenantId,
      type: 'AGENT_RUN_FAILED',
      flowInstanceId,
      payload: { error: errorMessage }
    });

    return {
      success: false,
      summary: `Agent run failed: ${errorMessage}`,
      actions,
      reasoning,
      questionsForFounder,
      turnsUsed: 0,
      error: errorMessage
    };
  }
}

/**
 * Convenience function for quick queries
 */
export async function askAgent(
  question: string,
  tenantId: string
): Promise<string> {
  const result = await runFounderAgent({
    goal: question,
    tenantId,
    goalType: 'chat',
    maxTurns: 10
  });

  return result.summary;
}
