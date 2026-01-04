/**
 * Communication tools for the agent
 *
 * These tools let the agent interact with the founder and external systems.
 * Key principle: the agent should ask when uncertain rather than guess.
 */

import type { Tool } from '@anthropic-ai/sdk';
import { prisma } from '@/l0/db';
import type { ToolResult } from './types';

export const communicationTools: Tool[] = [
  {
    name: 'ask_founder',
    description: `Ask the founder a clarifying question. Use this when:
- You need strategic input (e.g., which market to prioritize)
- You're uncertain about founder preferences
- A decision has significant consequences
- You've found something unexpected that needs review

The question will be queued for the founder. Include context so they can answer quickly.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        question: {
          type: 'string',
          description: 'The question to ask the founder'
        },
        context: {
          type: 'string',
          description: 'Background context to help founder answer'
        },
        options: {
          type: 'array',
          items: { type: 'string' },
          description: 'Suggested options if this is a choice question'
        },
        urgency: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'How urgently this needs an answer'
        },
        relatedEntityId: {
          type: 'string',
          description: 'ID of the idea/signal/experiment this relates to'
        }
      },
      required: ['question']
    }
  },
  {
    name: 'notify_founder',
    description: `Send a notification to the founder. Use this for:
- Important discoveries or insights
- Completed analysis or experiments
- Alerts about business metrics
- Weekly summaries

Notifications are informational - use ask_founder if you need a response.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        title: {
          type: 'string',
          description: 'Short notification title'
        },
        message: {
          type: 'string',
          description: 'Full notification message (keep concise)'
        },
        type: {
          type: 'string',
          enum: ['insight', 'alert', 'summary', 'completion'],
          description: 'Type of notification'
        },
        priority: {
          type: 'string',
          enum: ['low', 'normal', 'high'],
          description: 'Notification priority'
        },
        actionUrl: {
          type: 'string',
          description: 'Optional URL for founder to take action'
        }
      },
      required: ['title', 'message']
    }
  },
  {
    name: 'draft_summary',
    description: `Create a founder summary document. Use this to prepare weekly briefings
or analysis reports. The summary will be saved as a draft for founder review.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        title: {
          type: 'string',
          description: 'Summary title (e.g., "Week 42 Summary")'
        },
        narrative: {
          type: 'string',
          description: 'Main narrative (2-3 paragraphs)'
        },
        highlights: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key highlights (3-5 bullet points)'
        },
        concerns: {
          type: 'array',
          items: { type: 'string' },
          description: 'Concerns or risks to flag'
        },
        actions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              action: { type: 'string' },
              priority: { type: 'string' }
            }
          },
          description: 'Recommended actions (max 4)'
        },
        metrics: {
          type: 'object',
          description: 'Key metrics to include'
        }
      },
      required: ['title', 'narrative']
    }
  }
];

export async function executeCommunicationTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  try {
    switch (name) {
      case 'ask_founder':
        return await askFounder(input, tenantId);
      case 'notify_founder':
        return await notifyFounder(input, tenantId);
      case 'draft_summary':
        return await draftSummary(input, tenantId);
      default:
        return { success: false, error: `Unknown communication tool: ${name}` };
    }
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

async function askFounder(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { question, context, options, urgency, relatedEntityId } = input as {
    question: string;
    context?: string;
    options?: string[];
    urgency?: string;
    relatedEntityId?: string;
  };

  // Store the question as an event for the founder to see
  const event = await prisma.event.create({
    data: {
      tenantId,
      type: 'AGENT_QUESTION',
      payload: {
        question,
        context,
        options,
        urgency: urgency || 'medium',
        status: 'pending'
      },
      primaryEntityId: relatedEntityId,
      flowInstanceId: `agent-question-${Date.now()}`
    }
  });

  return {
    success: true,
    data: {
      questionId: event.id,
      message: 'Question queued for founder. The answer will be available in a future session.',
      status: 'pending'
    }
  };
}

async function notifyFounder(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { title, message, type, priority, actionUrl } = input as {
    title: string;
    message: string;
    type?: string;
    priority?: string;
    actionUrl?: string;
  };

  // Store notification as an event
  const event = await prisma.event.create({
    data: {
      tenantId,
      type: 'AGENT_NOTIFICATION',
      payload: {
        title,
        message,
        notificationType: type || 'insight',
        priority: priority || 'normal',
        actionUrl,
        read: false
      },
      flowInstanceId: `agent-notify-${Date.now()}`
    }
  });

  return {
    success: true,
    data: {
      notificationId: event.id,
      message: 'Notification sent to founder'
    }
  };
}

async function draftSummary(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { title, narrative, highlights, concerns, actions, metrics } = input as {
    title: string;
    narrative: string;
    highlights?: string[];
    concerns?: string[];
    actions?: { action: string; priority: string }[];
    metrics?: Record<string, unknown>;
  };

  // Create a draft founder summary
  const summary = await prisma.founderSummary.create({
    data: {
      tenantId,
      narrative,
      recommendedActions: actions?.map((a) => a.action) || [],
      status: 'DRAFT',
      metricsSnapshotId: null // Will be linked if metrics provided
    }
  });

  // Log the creation
  await prisma.event.create({
    data: {
      tenantId,
      type: 'FOUNDERSUMMARY_DRAFTED',
      payload: {
        title,
        highlights,
        concerns,
        metrics,
        actionCount: actions?.length || 0
      },
      primaryEntityId: summary.id,
      flowInstanceId: `agent-summary-${Date.now()}`
    }
  });

  return {
    success: true,
    data: {
      summaryId: summary.id,
      status: 'draft',
      message: 'Summary drafted and saved. Founder can review and approve.'
    }
  };
}
