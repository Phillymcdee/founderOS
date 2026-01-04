/**
 * Context Builder
 *
 * Builds the context that the agent sees at the start of each run.
 * This includes:
 * - Current business state (metrics, active ideas)
 * - Founder's intent and constraints
 * - Recent activity and decisions
 * - Any pending questions or actions
 */

import { prisma } from '@/l0/db';
import { getBusinessIntent } from '@/l3/businessIntent';
import { getIdeasIntent } from '@/l3/ideasIntent';

interface AgentContext {
  tenantId: string;
  businessMetrics: {
    mrr: number;
    activeCustomers: number;
    churnRate: number;
  } | null;
  ideaPipeline: {
    total: number;
    byState: Record<string, number>;
    topScoring: { id: string; title: string; score: number }[];
  };
  recentSignals: {
    count: number;
    sources: Record<string, number>;
  };
  activeExperiments: {
    id: string;
    ideaTitle: string;
    type: string;
    status: string;
  }[];
  founderIntent: {
    targetMrr: number;
    arpuFloor: number;
    excludedDomains: string[];
    founderStrengths: string[];
    maxActiveExperiments: number;
  };
  pendingQuestions: {
    id: string;
    question: string;
  }[];
  recentEvents: {
    type: string;
    summary: string;
    createdAt: Date;
  }[];
}

/**
 * Build context for the agent
 */
export async function buildContext(tenantId: string): Promise<string> {
  const ctx = await gatherContext(tenantId);
  return formatContext(ctx);
}

async function gatherContext(tenantId: string): Promise<AgentContext> {
  // Gather all context in parallel
  const [
    latestMetrics,
    ideas,
    signals,
    experiments,
    businessIntent,
    ideasIntent,
    pendingQuestions,
    recentEvents
  ] = await Promise.all([
    // Latest metrics
    prisma.metricsSnapshot.findFirst({
      where: { tenantId },
      orderBy: { periodEnd: 'desc' }
    }),

    // All ideas
    prisma.idea.findMany({
      where: { tenantId },
      orderBy: { totalScore: 'desc' }
    }),

    // Recent signals (last 7 days)
    prisma.ideaSignal.findMany({
      where: {
        tenantId,
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
      }
    }),

    // Active experiments
    prisma.ideaExperiment.findMany({
      where: {
        idea: { tenantId },
        result: 'PENDING'
      },
      include: { idea: { select: { title: true } } }
    }),

    // Business intent
    getBusinessIntent(tenantId),

    // Ideas intent
    getIdeasIntent(tenantId),

    // Pending questions from agent
    prisma.event.findMany({
      where: {
        tenantId,
        type: 'AGENT_QUESTION',
        payload: { path: ['status'], equals: 'pending' }
      },
      orderBy: { createdAt: 'desc' },
      take: 5
    }),

    // Recent events (last 3 days)
    prisma.event.findMany({
      where: {
        tenantId,
        createdAt: { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) }
      },
      orderBy: { createdAt: 'desc' },
      take: 20
    })
  ]);

  // Process ideas by state
  const byState: Record<string, number> = {};
  for (const idea of ideas) {
    byState[idea.state] = (byState[idea.state] || 0) + 1;
  }

  // Top scoring ideas
  const topScoring = ideas
    .filter((i) => i.state !== 'KILLED')
    .slice(0, 5)
    .map((i) => ({
      id: i.id,
      title: i.title,
      score: i.totalScore || 0
    }));

  // Signal sources
  const sourceCounts: Record<string, number> = {};
  for (const signal of signals) {
    sourceCounts[signal.source] = (sourceCounts[signal.source] || 0) + 1;
  }

  return {
    tenantId,
    businessMetrics: latestMetrics
      ? {
          mrr: latestMetrics.mrr,
          activeCustomers: latestMetrics.activeCustomers,
          churnRate:
            latestMetrics.mrr > 0
              ? latestMetrics.churnMrr / latestMetrics.mrr
              : 0
        }
      : null,
    ideaPipeline: {
      total: ideas.length,
      byState,
      topScoring
    },
    recentSignals: {
      count: signals.length,
      sources: sourceCounts
    },
    activeExperiments: experiments.map((e) => ({
      id: e.id,
      ideaTitle: e.idea.title,
      type: e.type,
      status: e.result
    })),
    founderIntent: {
      targetMrr: businessIntent.intent.targetMrr,
      arpuFloor: ideasIntent.filters.arpuFloor,
      excludedDomains: ideasIntent.filters.excludedDomains,
      founderStrengths: ideasIntent.filters.founderStrengths,
      maxActiveExperiments: ideasIntent.filters.maxActiveExperiments
    },
    pendingQuestions: pendingQuestions.map((e) => ({
      id: e.id,
      question: (e.payload as Record<string, unknown>).question as string
    })),
    recentEvents: recentEvents.slice(0, 10).map((e) => ({
      type: e.type,
      summary: summarizeEvent(e),
      createdAt: e.createdAt
    }))
  };
}

function summarizeEvent(event: { type: string; payload: unknown }): string {
  const payload = event.payload as Record<string, unknown>;

  switch (event.type) {
    case 'IDEA_CREATED':
      return `New idea: ${payload.title}`;
    case 'IDEA_SCORED':
      return `Idea scored: ${payload.score}/15`;
    case 'IDEA_STATE_CHANGED':
      return `Idea moved to ${payload.newState}`;
    case 'EXPERIMENT_DESIGNED':
      return `Experiment designed: ${payload.type}`;
    case 'FLOW_COMPLETED':
      return `Flow completed: ${payload.flowType || 'unknown'}`;
    default:
      return event.type;
  }
}

function formatContext(ctx: AgentContext): string {
  const sections: string[] = [];

  // Business metrics
  if (ctx.businessMetrics) {
    sections.push(`### Business Metrics
- MRR: $${ctx.businessMetrics.mrr.toLocaleString()}
- Active Customers: ${ctx.businessMetrics.activeCustomers}
- Churn Rate: ${(ctx.businessMetrics.churnRate * 100).toFixed(1)}%`);
  } else {
    sections.push('### Business Metrics\nNo metrics available yet.');
  }

  // Idea pipeline
  sections.push(`### Idea Pipeline
- Total ideas: ${ctx.ideaPipeline.total}
- By state: ${Object.entries(ctx.ideaPipeline.byState)
    .map(([k, v]) => `${k}(${v})`)
    .join(', ')}
${
  ctx.ideaPipeline.topScoring.length > 0
    ? `- Top scoring:\n${ctx.ideaPipeline.topScoring.map((i) => `  - ${i.title} (score: ${i.score})`).join('\n')}`
    : '- No scored ideas yet'
}`);

  // Recent signals
  sections.push(`### Recent Signals (Last 7 Days)
- Total: ${ctx.recentSignals.count}
- By source: ${Object.entries(ctx.recentSignals.sources)
    .map(([k, v]) => `${k}(${v})`)
    .join(', ') || 'none'}`);

  // Active experiments
  if (ctx.activeExperiments.length > 0) {
    sections.push(`### Active Experiments
${ctx.activeExperiments.map((e) => `- ${e.type} for "${e.ideaTitle}"`).join('\n')}`);
  }

  // Founder intent
  sections.push(`### Founder Constraints
- Target MRR: $${ctx.founderIntent.targetMrr.toLocaleString()}
- Minimum ARPU: $${ctx.founderIntent.arpuFloor}
- Excluded domains: ${ctx.founderIntent.excludedDomains.join(', ')}
- Founder strengths: ${ctx.founderIntent.founderStrengths.join(', ')}
- Max active experiments: ${ctx.founderIntent.maxActiveExperiments}`);

  // Pending questions
  if (ctx.pendingQuestions.length > 0) {
    sections.push(`### Pending Questions for Founder
${ctx.pendingQuestions.map((q) => `- ${q.question}`).join('\n')}`);
  }

  // Recent events
  if (ctx.recentEvents.length > 0) {
    sections.push(`### Recent Activity
${ctx.recentEvents.slice(0, 5).map((e) => `- ${e.summary}`).join('\n')}`);
  }

  return sections.join('\n\n');
}
