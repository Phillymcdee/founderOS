/**
 * Database tools for the agent
 *
 * These tools give the agent access to query and modify the database.
 * The agent uses these to ground its reasoning in real data.
 */

import type { Tool } from '@anthropic-ai/sdk';
import { prisma } from '@/l0/db';
import type { ToolResult } from './types';

export const databaseTools: Tool[] = [
  {
    name: 'query_ideas',
    description: `Query ideas from the database. Use this to understand what ideas already exist,
their current state, and scores. Always query before creating new ideas to avoid duplicates.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        state: {
          type: 'string',
          enum: ['BACKLOG', 'SCORING', 'EXPERIMENTING', 'VALIDATED', 'KILLED'],
          description: 'Filter by idea state (optional)'
        },
        minScore: {
          type: 'number',
          description: 'Minimum total score to include (optional)'
        },
        search: {
          type: 'string',
          description: 'Search term to match in title or description (optional)'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of ideas to return (default 20)'
        }
      },
      required: []
    }
  },
  {
    name: 'query_signals',
    description: `Query market signals from the database. Use this to see what signals have been
collected and identify patterns.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        source: {
          type: 'string',
          description: 'Filter by signal source (e.g., "reddit", "linkedin", "g2")'
        },
        search: {
          type: 'string',
          description: 'Search term to match in signal content'
        },
        since: {
          type: 'string',
          description: 'ISO date string - only signals after this date'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of signals to return (default 50)'
        }
      },
      required: []
    }
  },
  {
    name: 'query_experiments',
    description: `Query experiments for ideas. Use this to see what validation tests have been run
and their results.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        ideaId: {
          type: 'string',
          description: 'Get experiments for a specific idea'
        },
        status: {
          type: 'string',
          enum: ['PENDING', 'PASSED', 'FAILED', 'INCONCLUSIVE'],
          description: 'Filter by experiment result'
        },
        type: {
          type: 'string',
          enum: ['SIGNAL', 'WORKFLOW', 'AGENT_OWNERSHIP'],
          description: 'Filter by experiment type'
        },
        limit: {
          type: 'number',
          description: 'Maximum number to return (default 20)'
        }
      },
      required: []
    }
  },
  {
    name: 'query_metrics',
    description: `Get business metrics snapshots. Use this to understand the current state of the
business (MRR, churn, customer count, etc.)`,
    input_schema: {
      type: 'object' as const,
      properties: {
        latest: {
          type: 'boolean',
          description: 'If true, return only the most recent snapshot'
        },
        since: {
          type: 'string',
          description: 'ISO date string - only snapshots after this date'
        }
      },
      required: []
    }
  },
  {
    name: 'query_archetypes',
    description: `Get archetype instances - pre-defined product patterns with scoring.
Use this to see which product archetypes have been evaluated.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        patternKey: {
          type: 'string',
          description: 'Filter by pattern (cashflow_guardian, revops_signal_watch, ops_control_panel)'
        },
        minScore: {
          type: 'number',
          description: 'Minimum total score'
        },
        limit: {
          type: 'number',
          description: 'Maximum number to return (default 10)'
        }
      },
      required: []
    }
  },
  {
    name: 'save_idea',
    description: `Create a new idea or update an existing one. Use this after discovering a
promising opportunity that doesn't already exist in the database.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        id: {
          type: 'string',
          description: 'Idea ID (required for updates, omit for new ideas)'
        },
        title: {
          type: 'string',
          description: 'Idea title (required for new ideas)'
        },
        description: {
          type: 'string',
          description: 'Full description of the idea'
        },
        transformation: {
          type: 'string',
          description: 'Transformation statement: "We take X, apply Y, deliver Z for W"'
        },
        icpDescription: {
          type: 'string',
          description: 'Who is this for? Be specific.'
        },
        arpuEstimate: {
          type: 'number',
          description: 'Estimated monthly price per customer'
        },
        state: {
          type: 'string',
          enum: ['BACKLOG', 'SCORING', 'EXPERIMENTING', 'VALIDATED', 'KILLED'],
          description: 'Idea state (defaults to BACKLOG for new ideas)'
        },
        sourceSignalIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'IDs of signals that inspired this idea'
        }
      },
      required: []
    }
  },
  {
    name: 'save_experiment',
    description: `Record an experiment for an idea. Use this when designing or logging experiments.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        ideaId: {
          type: 'string',
          description: 'ID of the idea this experiment is for'
        },
        type: {
          type: 'string',
          enum: ['SIGNAL', 'WORKFLOW', 'AGENT_OWNERSHIP'],
          description: 'Type of experiment'
        },
        description: {
          type: 'string',
          description: 'Full description of the experiment design and results'
        },
        result: {
          type: 'string',
          enum: ['PENDING', 'PASSED', 'FAILED', 'INCONCLUSIVE'],
          description: 'Experiment result (PENDING if not yet run)'
        }
      },
      required: ['ideaId', 'type', 'description']
    }
  },
  {
    name: 'log_event',
    description: `Record an event for audit trail. Use this to log important decisions or actions.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        type: {
          type: 'string',
          description: 'Event type (e.g., IDEA_CREATED, EXPERIMENT_DESIGNED)'
        },
        payload: {
          type: 'object',
          description: 'Event data'
        },
        primaryEntityId: {
          type: 'string',
          description: 'ID of the main entity this event relates to'
        }
      },
      required: ['type']
    }
  }
];

export async function executeDatabaseTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  try {
    switch (name) {
      case 'query_ideas':
        return await queryIdeas(input, tenantId);
      case 'query_signals':
        return await querySignals(input, tenantId);
      case 'query_experiments':
        return await queryExperiments(input, tenantId);
      case 'query_metrics':
        return await queryMetrics(input, tenantId);
      case 'query_archetypes':
        return await queryArchetypes(input, tenantId);
      case 'save_idea':
        return await saveIdea(input, tenantId);
      case 'save_experiment':
        return await saveExperiment(input, tenantId);
      case 'log_event':
        return await logEventTool(input, tenantId);
      default:
        return { success: false, error: `Unknown database tool: ${name}` };
    }
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

async function queryIdeas(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { state, minScore, search, limit = 20 } = input as {
    state?: string;
    minScore?: number;
    search?: string;
    limit?: number;
  };

  const where: Record<string, unknown> = { tenantId };

  if (state) {
    where.state = state;
  }

  if (minScore) {
    where.totalScore = { gte: minScore };
  }

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } }
    ];
  }

  const ideas = await prisma.idea.findMany({
    where,
    orderBy: { totalScore: 'desc' },
    take: limit,
    include: {
      experiments: {
        orderBy: { createdAt: 'desc' },
        take: 3
      }
    }
  });

  return {
    success: true,
    data: {
      count: ideas.length,
      ideas: ideas.map((idea) => ({
        id: idea.id,
        title: idea.title,
        description: idea.description,
        transformation: idea.transformation,
        icpDescription: idea.icpDescription,
        arpuEstimate: idea.arpuEstimate,
        state: idea.state,
        scores: {
          painFrequency: idea.painFrequency,
          agentLeverage: idea.agentLeverage,
          dataSurface: idea.dataSurface,
          repeatability: idea.repeatability,
          total: idea.totalScore
        },
        hardFilters: {
          passesMarket: idea.passesMarket,
          passesRegulation: idea.passesRegulation,
          passesAgentFit: idea.passesAgentFit,
          passesFounderFit: idea.passesFounderFit
        },
        recentExperiments: idea.experiments.map((e) => ({
          type: e.type,
          result: e.result,
          description: e.description.slice(0, 200)
        })),
        createdAt: idea.createdAt,
        updatedAt: idea.updatedAt
      }))
    }
  };
}

async function querySignals(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { source, search, since, limit = 50 } = input as {
    source?: string;
    search?: string;
    since?: string;
    limit?: number;
  };

  const where: Record<string, unknown> = { tenantId };

  if (source) {
    where.source = { contains: source, mode: 'insensitive' };
  }

  if (search) {
    where.content = { contains: search, mode: 'insensitive' };
  }

  if (since) {
    where.createdAt = { gte: new Date(since) };
  }

  const signals = await prisma.ideaSignal.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit
  });

  return {
    success: true,
    data: {
      count: signals.length,
      signals: signals.map((s) => ({
        id: s.id,
        source: s.source,
        content: s.content,
        createdAt: s.createdAt
      }))
    }
  };
}

async function queryExperiments(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { ideaId, status, type, limit = 20 } = input as {
    ideaId?: string;
    status?: string;
    type?: string;
    limit?: number;
  };

  const where: Record<string, unknown> = {};

  if (ideaId) {
    where.ideaId = ideaId;
  }

  if (status) {
    where.result = status;
  }

  if (type) {
    where.type = type;
  }

  // Filter by tenant through idea relationship
  where.idea = { tenantId };

  const experiments = await prisma.ideaExperiment.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      idea: {
        select: { id: true, title: true }
      }
    }
  });

  return {
    success: true,
    data: {
      count: experiments.length,
      experiments: experiments.map((e) => ({
        id: e.id,
        ideaId: e.ideaId,
        ideaTitle: e.idea.title,
        type: e.type,
        result: e.result,
        description: e.description,
        createdAt: e.createdAt
      }))
    }
  };
}

async function queryMetrics(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { latest, since } = input as {
    latest?: boolean;
    since?: string;
  };

  const where: Record<string, unknown> = { tenantId };

  if (since) {
    where.periodEnd = { gte: new Date(since) };
  }

  if (latest) {
    const snapshot = await prisma.metricsSnapshot.findFirst({
      where,
      orderBy: { periodEnd: 'desc' }
    });

    return {
      success: true,
      data: snapshot
        ? {
            mrr: snapshot.mrr,
            newMrr: snapshot.newMrr,
            churnMrr: snapshot.churnMrr,
            activeCustomers: snapshot.activeCustomers,
            periodEnd: snapshot.periodEnd
          }
        : null
    };
  }

  const snapshots = await prisma.metricsSnapshot.findMany({
    where,
    orderBy: { periodEnd: 'desc' },
    take: 10
  });

  return {
    success: true,
    data: {
      count: snapshots.length,
      snapshots: snapshots.map((s) => ({
        mrr: s.mrr,
        newMrr: s.newMrr,
        churnMrr: s.churnMrr,
        activeCustomers: s.activeCustomers,
        periodEnd: s.periodEnd
      }))
    }
  };
}

async function queryArchetypes(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { patternKey, minScore, limit = 10 } = input as {
    patternKey?: string;
    minScore?: number;
    limit?: number;
  };

  const where: Record<string, unknown> = { tenantId };

  if (patternKey) {
    where.patternKey = patternKey;
  }

  if (minScore) {
    where.totalScore = { gte: minScore };
  }

  const archetypes = await prisma.archetypeInstance.findMany({
    where,
    orderBy: { totalScore: 'desc' },
    take: limit
  });

  return {
    success: true,
    data: {
      count: archetypes.length,
      archetypes: archetypes.map((a) => ({
        id: a.id,
        patternKey: a.patternKey,
        icpKey: a.icpKey,
        label: a.label,
        summary: a.summary,
        icpDescription: a.icpDescription,
        scores: {
          monetization: a.monetization,
          dataSurface: a.dataSurface,
          agentLeverage: a.agentLeverage,
          reachability: a.reachability,
          osFit: a.osFit,
          total: a.totalScore
        },
        demandTestVerdict: a.lastDemandTestVerdict,
        linkedIdeaId: a.linkedIdeaId
      }))
    }
  };
}

async function saveIdea(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const {
    id,
    title,
    description,
    transformation,
    icpDescription,
    arpuEstimate,
    state,
    sourceSignalIds
  } = input as {
    id?: string;
    title?: string;
    description?: string;
    transformation?: string;
    icpDescription?: string;
    arpuEstimate?: number;
    state?: string;
    sourceSignalIds?: string[];
  };

  if (id) {
    // Update existing idea
    const updated = await prisma.idea.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(description && { description }),
        ...(transformation && { transformation }),
        ...(icpDescription && { icpDescription }),
        ...(arpuEstimate && { arpuEstimate }),
        ...(state && { state })
      }
    });

    return {
      success: true,
      data: { id: updated.id, action: 'updated' }
    };
  }

  // Create new idea
  if (!title) {
    return { success: false, error: 'Title is required for new ideas' };
  }

  const created = await prisma.idea.create({
    data: {
      tenantId,
      title,
      description: description || '',
      transformation,
      icpDescription,
      arpuEstimate: arpuEstimate || 0,
      state: state || 'BACKLOG',
      sourceSignalIds: sourceSignalIds || []
    }
  });

  return {
    success: true,
    data: { id: created.id, action: 'created' }
  };
}

async function saveExperiment(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { ideaId, type, description, result } = input as {
    ideaId: string;
    type: string;
    description: string;
    result?: string;
  };

  // Verify idea belongs to tenant
  const idea = await prisma.idea.findFirst({
    where: { id: ideaId, tenantId }
  });

  if (!idea) {
    return { success: false, error: 'Idea not found' };
  }

  const experiment = await prisma.ideaExperiment.create({
    data: {
      ideaId,
      type,
      description,
      result: result || 'PENDING'
    }
  });

  return {
    success: true,
    data: { id: experiment.id, action: 'created' }
  };
}

async function logEventTool(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { type, payload, primaryEntityId } = input as {
    type: string;
    payload?: Record<string, unknown>;
    primaryEntityId?: string;
  };

  const event = await prisma.event.create({
    data: {
      tenantId,
      type,
      payload: payload || {},
      primaryEntityId,
      flowInstanceId: `agent-${Date.now()}`
    }
  });

  return {
    success: true,
    data: { id: event.id }
  };
}
