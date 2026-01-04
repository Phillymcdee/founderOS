/**
 * Analysis tools for the agent
 *
 * These tools help the agent evaluate ideas and analyze markets.
 * Unlike the old architecture, these return rich context for the agent
 * to reason about, rather than hardcoded scores.
 */

import type { Tool } from '@anthropic-ai/sdk';
import { prisma } from '@/l0/db';
import { getIdeasIntent } from '@/l3/ideasIntent';
import type { ToolResult, IdeaEvaluation, MarketAnalysis } from './types';

export const analysisTools: Tool[] = [
  {
    name: 'evaluate_idea',
    description: `Evaluate an idea against the founder's criteria. Returns structured scores,
reasoning, risks, and recommendations. Use this when you need to assess whether an idea
is worth pursuing. The evaluation considers:
- Market fit (ARPU, domain restrictions)
- Agent leverage (can AI automate this?)
- Founder fit (matches founder strengths?)
- Data access (can we get the data needed?)
- Competitive landscape (existing solutions?)`,
    input_schema: {
      type: 'object' as const,
      properties: {
        ideaId: {
          type: 'string',
          description: 'ID of existing idea to evaluate'
        },
        title: {
          type: 'string',
          description: 'Idea title (required if no ideaId)'
        },
        description: {
          type: 'string',
          description: 'Idea description (required if no ideaId)'
        },
        icpDescription: {
          type: 'string',
          description: 'Target customer profile'
        },
        arpuEstimate: {
          type: 'number',
          description: 'Estimated monthly price per customer'
        }
      },
      required: []
    }
  },
  {
    name: 'compare_ideas',
    description: `Compare multiple ideas head-to-head. Returns comparative analysis with
recommendation on which to prioritize. Use this when choosing between ideas.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        ideaIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'IDs of ideas to compare (2-5 ideas)'
        },
        criteria: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific criteria to weight (optional)'
        }
      },
      required: ['ideaIds']
    }
  },
  {
    name: 'find_similar_ideas',
    description: `Find ideas similar to a given description or existing idea.
Use this to check for duplicates before creating new ideas.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        ideaId: {
          type: 'string',
          description: 'Find ideas similar to this one'
        },
        description: {
          type: 'string',
          description: 'Find ideas similar to this description'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of similar ideas to return (default 5)'
        }
      },
      required: []
    }
  },
  {
    name: 'analyze_signal_patterns',
    description: `Analyze a set of signals to identify patterns and clusters.
Use this to discover themes in market signals that could become ideas.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        signalIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific signal IDs to analyze (optional)'
        },
        source: {
          type: 'string',
          description: 'Filter signals by source'
        },
        since: {
          type: 'string',
          description: 'Only analyze signals after this date (ISO string)'
        }
      },
      required: []
    }
  }
];

export async function executeAnalysisTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  try {
    switch (name) {
      case 'evaluate_idea':
        return await evaluateIdea(input, tenantId);
      case 'compare_ideas':
        return await compareIdeas(input, tenantId);
      case 'find_similar_ideas':
        return await findSimilarIdeas(input, tenantId);
      case 'analyze_signal_patterns':
        return await analyzeSignalPatterns(input, tenantId);
      default:
        return { success: false, error: `Unknown analysis tool: ${name}` };
    }
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

async function evaluateIdea(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { ideaId, title, description, icpDescription, arpuEstimate } = input as {
    ideaId?: string;
    title?: string;
    description?: string;
    icpDescription?: string;
    arpuEstimate?: number;
  };

  // Get the idea from database or use provided details
  let idea: {
    id?: string;
    title: string;
    description: string;
    icpDescription?: string | null;
    arpuEstimate?: number | null;
  };

  if (ideaId) {
    const dbIdea = await prisma.idea.findFirst({
      where: { id: ideaId, tenantId }
    });
    if (!dbIdea) {
      return { success: false, error: 'Idea not found' };
    }
    idea = dbIdea;
  } else if (title && description) {
    idea = { title, description, icpDescription, arpuEstimate };
  } else {
    return { success: false, error: 'Either ideaId or title+description required' };
  }

  // Get founder's intent/constraints
  const { filters: intent } = await getIdeasIntent(tenantId);

  // Get similar ideas for comparison
  const similarIdeas = await prisma.idea.findMany({
    where: {
      tenantId,
      id: { not: idea.id },
      state: { in: ['EXPERIMENTING', 'VALIDATED'] }
    },
    take: 5
  });

  // Build evaluation context
  const descLower = idea.description.toLowerCase();

  // Check hard filters
  const filterResults = {
    arpu: (idea.arpuEstimate || 0) >= intent.arpuFloor,
    regulation: !intent.excludedDomains.some((d) =>
      descLower.includes(d.toLowerCase())
    ),
    agentFit: intent.agentFitKeywords.some((k) =>
      descLower.includes(k.toLowerCase())
    ),
    founderFit: intent.founderStrengths.some((s) =>
      descLower.includes(s.toLowerCase())
    )
  };

  // Score each dimension (1-3)
  const scores = {
    marketFit: filterResults.arpu && filterResults.regulation ? 3 : filterResults.arpu ? 2 : 1,
    agentLeverage: filterResults.agentFit ? 3 : descLower.includes('automat') ? 2 : 1,
    founderFit: filterResults.founderFit ? 3 : 2,
    dataAccess: ['email', 'stripe', 'crm', 'hubspot', 'salesforce', 'gmail'].some((d) =>
      descLower.includes(d)
    )
      ? 3
      : 2,
    competitiveRisk: 2, // Default medium risk - would need web search to assess properly
    total: 0
  };

  scores.total =
    scores.marketFit +
    scores.agentLeverage +
    scores.founderFit +
    scores.dataAccess +
    (4 - scores.competitiveRisk); // Invert risk for total

  // Identify risks
  const risks: string[] = [];
  if (!filterResults.arpu) {
    risks.push(`ARPU ($${idea.arpuEstimate || 0}) below floor ($${intent.arpuFloor})`);
  }
  if (!filterResults.agentFit) {
    risks.push('No clear agent leverage keywords found - may require significant manual work');
  }
  if (similarIdeas.length > 0) {
    risks.push(`${similarIdeas.length} similar ideas already in pipeline - potential overlap`);
  }

  // Identify opportunities
  const opportunities: string[] = [];
  if (filterResults.agentFit) {
    opportunities.push('Strong agent leverage - automation should be feasible');
  }
  if (scores.dataAccess === 3) {
    opportunities.push('Clear data surface access - can likely integrate quickly');
  }
  if (filterResults.founderFit) {
    opportunities.push('Matches founder strengths - competitive advantage in execution');
  }

  // Determine recommendation
  let recommendation: 'pursue' | 'experiment' | 'pivot' | 'kill';
  if (!filterResults.arpu || !filterResults.regulation) {
    recommendation = 'kill';
  } else if (scores.total >= 12) {
    recommendation = 'pursue';
  } else if (scores.total >= 9) {
    recommendation = 'experiment';
  } else {
    recommendation = 'pivot';
  }

  const evaluation: IdeaEvaluation = {
    ideaId: idea.id,
    title: idea.title,
    scores,
    passesHardFilters: Object.values(filterResults).every(Boolean),
    filterResults,
    risks,
    opportunities,
    recommendation,
    reasoning: `Evaluated against ${intent.founderStrengths.length} founder strengths. ` +
      `${risks.length} risks identified. ` +
      `Total score: ${scores.total}/15.`,
    similarIdeas: similarIdeas.map((s) => ({
      id: s.id,
      title: s.title,
      similarity: 'same-pipeline'
    }))
  };

  return { success: true, data: evaluation };
}

async function compareIdeas(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { ideaIds, criteria } = input as {
    ideaIds: string[];
    criteria?: string[];
  };

  if (!ideaIds || ideaIds.length < 2) {
    return { success: false, error: 'Need at least 2 idea IDs to compare' };
  }

  const ideas = await prisma.idea.findMany({
    where: {
      id: { in: ideaIds },
      tenantId
    },
    include: {
      experiments: true
    }
  });

  if (ideas.length < 2) {
    return { success: false, error: 'Could not find enough ideas to compare' };
  }

  const comparison = ideas.map((idea) => ({
    id: idea.id,
    title: idea.title,
    scores: {
      painFrequency: idea.painFrequency,
      agentLeverage: idea.agentLeverage,
      dataSurface: idea.dataSurface,
      repeatability: idea.repeatability,
      total: idea.totalScore
    },
    state: idea.state,
    experimentCount: idea.experiments.length,
    passedExperiments: idea.experiments.filter((e) => e.result === 'PASSED').length,
    arpuEstimate: idea.arpuEstimate
  }));

  // Rank by total score
  const ranked = [...comparison].sort((a, b) => b.scores.total - a.scores.total);

  return {
    success: true,
    data: {
      comparison,
      ranking: ranked.map((r) => r.id),
      recommendation: `${ranked[0].title} has the highest score (${ranked[0].scores.total}). ` +
        `Consider factors beyond score: validation progress, founder interest, timing.`,
      criteriaApplied: criteria || ['total_score']
    }
  };
}

async function findSimilarIdeas(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { ideaId, description, limit = 5 } = input as {
    ideaId?: string;
    description?: string;
    limit?: number;
  };

  let searchText: string;

  if (ideaId) {
    const idea = await prisma.idea.findFirst({
      where: { id: ideaId, tenantId }
    });
    if (!idea) {
      return { success: false, error: 'Idea not found' };
    }
    searchText = `${idea.title} ${idea.description}`;
  } else if (description) {
    searchText = description;
  } else {
    return { success: false, error: 'Either ideaId or description required' };
  }

  // Simple keyword-based similarity (in production, use embeddings)
  const keywords = searchText
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 4);

  const allIdeas = await prisma.idea.findMany({
    where: {
      tenantId,
      ...(ideaId && { id: { not: ideaId } })
    }
  });

  const scored = allIdeas.map((idea) => {
    const ideaText = `${idea.title} ${idea.description}`.toLowerCase();
    const matches = keywords.filter((k) => ideaText.includes(k));
    return {
      idea,
      score: matches.length / keywords.length
    };
  });

  const similar = scored
    .filter((s) => s.score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    success: true,
    data: {
      count: similar.length,
      similar: similar.map((s) => ({
        id: s.idea.id,
        title: s.idea.title,
        description: s.idea.description.slice(0, 200),
        state: s.idea.state,
        similarityScore: Math.round(s.score * 100)
      }))
    }
  };
}

async function analyzeSignalPatterns(
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  const { signalIds, source, since } = input as {
    signalIds?: string[];
    source?: string;
    since?: string;
  };

  const where: Record<string, unknown> = { tenantId };

  if (signalIds) {
    where.id = { in: signalIds };
  }
  if (source) {
    where.source = { contains: source, mode: 'insensitive' };
  }
  if (since) {
    where.createdAt = { gte: new Date(since) };
  }

  const signals = await prisma.ideaSignal.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100
  });

  if (signals.length === 0) {
    return {
      success: true,
      data: { patterns: [], message: 'No signals found matching criteria' }
    };
  }

  // Simple pattern detection based on keyword frequency
  const keywordCounts: Record<string, { count: number; signals: string[] }> = {};
  const importantKeywords = [
    'crm', 'email', 'inbox', 'invoice', 'spend', 'automation', 'ai', 'report',
    'dashboard', 'alert', 'monitor', 'track', 'revenue', 'churn', 'support',
    'ticket', 'pipeline', 'forecast', 'budget', 'ops', 'workflow'
  ];

  for (const signal of signals) {
    const content = signal.content.toLowerCase();
    for (const keyword of importantKeywords) {
      if (content.includes(keyword)) {
        if (!keywordCounts[keyword]) {
          keywordCounts[keyword] = { count: 0, signals: [] };
        }
        keywordCounts[keyword].count++;
        keywordCounts[keyword].signals.push(signal.id);
      }
    }
  }

  // Find clusters (keywords that appear together)
  const patterns = Object.entries(keywordCounts)
    .filter(([_, v]) => v.count >= 3)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
    .map(([keyword, data]) => ({
      theme: keyword,
      signalCount: data.count,
      strength: data.count >= 10 ? 'strong' : data.count >= 5 ? 'moderate' : 'weak',
      sampleSignalIds: data.signals.slice(0, 3)
    }));

  return {
    success: true,
    data: {
      totalSignals: signals.length,
      patterns,
      sourceCounts: signals.reduce(
        (acc, s) => {
          acc[s.source] = (acc[s.source] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      )
    }
  };
}
