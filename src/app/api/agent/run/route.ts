/**
 * Agent Run API
 *
 * POST /api/agent/run
 *
 * Runs the Founder Agent with a goal. Returns the agent's summary,
 * actions taken, and any questions for the founder.
 */

import { NextRequest, NextResponse } from 'next/server';
import { runFounderAgent } from '@/agent/runtime';

const DEMO_TENANT_ID = 'demo-tenant-001';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { goal, goalType, tenantId = DEMO_TENANT_ID } = body;

    if (!goal || typeof goal !== 'string') {
      return NextResponse.json(
        { error: 'Goal is required and must be a string' },
        { status: 400 }
      );
    }

    const result = await runFounderAgent({
      goal,
      tenantId,
      goalType,
      onToolCall: (tool, input) => {
        console.log(`[Agent] Tool: ${tool}`, JSON.stringify(input).slice(0, 100));
      },
      onThinking: (thought) => {
        console.log(`[Agent] Thinking:`, thought.slice(0, 200));
      }
    });

    return NextResponse.json({
      success: result.success,
      summary: result.summary,
      actions: result.actions.map((a) => ({
        tool: a.tool,
        input: a.input,
        timestamp: a.timestamp
      })),
      reasoning: result.reasoning,
      questionsForFounder: result.questionsForFounder,
      turnsUsed: result.turnsUsed,
      error: result.error
    });
  } catch (error) {
    console.error('[Agent API Error]', error);
    return NextResponse.json(
      { error: 'Internal server error', details: String(error) },
      { status: 500 }
    );
  }
}

/**
 * GET /api/agent/run
 *
 * Returns available goal types and example prompts
 */
export async function GET() {
  return NextResponse.json({
    availableGoalTypes: ['discover', 'evaluate', 'experiment', 'summarize', 'chat'],
    exampleGoals: {
      discover: 'Find the most promising new opportunity this week',
      evaluate: 'Evaluate the RevOps Signal Watch idea',
      experiment: 'Design a validation test for the CFO dashboard idea',
      summarize: 'Prepare this week\'s founder summary',
      chat: 'What ideas are currently in experimentation?'
    },
    documentation: 'POST with { goal: string, goalType?: string, tenantId?: string }'
  });
}
