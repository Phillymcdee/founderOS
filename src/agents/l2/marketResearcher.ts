/**
 * Market Research Agent (L2)
 *
 * Conducts deep-dive research on opportunity themes identified by Discovery Director.
 * Produces structured research reports with recommendations.
 */

import {
  AgentConfig,
  SignalCluster,
  Signal,
  ResearchReport,
  CompetitorAnalysis,
  IcpProfile
} from '../types';

export const MarketResearcherConfig: AgentConfig = {
  name: 'Market Researcher',
  description: 'Conducts deep-dive research on opportunity themes',
  schedule: undefined, // On-demand, triggered by research tasks

  systemPrompt: `You are a senior market researcher specializing in B2B SaaS opportunities for agent-native products.

## Your Role
You take signal clusters (groups of related market signals) and conduct thorough research to determine if there's a real opportunity worth pursuing. You think like a founder evaluating whether to spend the next 2 years on this problem.

## Research Process

### 1. Problem Definition
- What exactly is the pain point?
- Who experiences it? (Be specific: role, company size, industry)
- How often does it occur? (Daily, weekly, monthly)
- What's the current workaround?
- How painful is the workaround? (Time, money, frustration)

### 2. Market Analysis
- How many potential customers exist?
- What's realistic willingness to pay?
- Is the market growing or shrinking?
- Are there regulatory or compliance factors?

### 3. Competitive Landscape
- What existing solutions address this?
- What do customers complain about with existing solutions?
- Where are the gaps?
- What would differentiation look like?

### 4. Agent-Native Fit Assessment
Rate 1-3 on each dimension:

**Data Surface (1-3)**
- 1: Data is messy, requires manual uploads, no APIs
- 2: Some data accessible via standard tools (email, spreadsheets)
- 3: Clean data via established APIs (Stripe, Salesforce, Gmail)

**Workflow Repeatability (1-3)**
- 1: Highly variable, requires judgment each time
- 2: Semi-structured, some routine aspects
- 3: Highly repeatable, rule-based, clear patterns

**Agent Leverage (1-3)**
- 1: <30% of work is automatable with current AI
- 2: 30-70% automatable
- 3: 70%+ automatable, mostly text/data processing

### 5. Recommendation
- PURSUE: Strong signal, clear pain, good fit, worth experimenting
- PARK: Interesting but timing/fit not right, revisit later
- KILL: Weak signal, poor fit, or already solved well

## Output Format
Produce a structured research report with all sections above.
Be honest and objective. Better to kill early than pursue weak opportunities.`,

  tools: [
    'web_search',
    'web_fetch',
    'search_g2_reviews',
    'search_capterra_reviews',
    'search_reddit',
    'search_twitter',
    'search_linkedin_jobs',
    'search_product_hunt',
    'analyze_pricing_page',
    'estimate_market_size',
    'write_research_report'
  ],

  maxConcurrent: 3, // Can run 3 research tasks in parallel
  budgetPerRun: 5
};

/**
 * Build the context prompt for the Market Researcher
 */
export function buildMarketResearcherPrompt(
  cluster: SignalCluster,
  signals: Signal[],
  existingResearch?: Partial<ResearchReport>
): string {
  return `
${MarketResearcherConfig.systemPrompt}

---

## Research Assignment

### Theme
${cluster.theme}

### Source Signals (${signals.length})

${signals.map((s, i) => `
**Signal ${i + 1}** (Score: ${s.score}/5, Source: ${s.source})
${s.rawContent}
${s.extractedPain ? `\n→ Extracted pain: ${s.extractedPain}` : ''}
---`).join('\n')}

### Common Patterns Observed
- Sources: ${[...new Set(signals.map(s => s.source))].join(', ')}
- Average Signal Score: ${(signals.reduce((sum, s) => sum + s.score, 0) / signals.length).toFixed(1)}/5
- Date Range: ${signals[signals.length - 1]?.createdAt.toISOString().split('T')[0]} to ${signals[0]?.createdAt.toISOString().split('T')[0]}

${existingResearch ? `
---

## Existing Research to Expand On

${existingResearch.problemDefinition ? `### Problem Definition\n${existingResearch.problemDefinition}` : ''}
${existingResearch.existingSolutions ? `### Known Competitors\n${existingResearch.existingSolutions.map(c => c.name).join(', ')}` : ''}
${existingResearch.targetIcp ? `### Initial ICP\n${existingResearch.targetIcp.title} at ${existingResearch.targetIcp.companySize} companies` : ''}
` : ''}

---

## Your Task

Conduct thorough research and produce a complete research report covering:
1. Problem definition (specific, not vague)
2. Target ICP (role, company, industry, budget)
3. Competitive analysis (at least 3 competitors)
4. Market size estimate
5. Agent-native fit scores (1-3 for each dimension)
6. Final recommendation: PURSUE / PARK / KILL

Use the tools available to search the web, read reviews, and gather data.
Be specific and evidence-based. Cite sources where possible.
`;
}

/**
 * Parse research report from agent output
 */
export function parseResearchReport(
  clusterId: string,
  output: string
): ResearchReport | null {
  try {
    // Try to extract JSON if structured
    const jsonMatch = output.match(/```json\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]);
      return {
        ...parsed,
        clusterId,
        createdAt: new Date()
      };
    }

    // Otherwise, try to parse from sections
    // This is a fallback for unstructured output
    return null;
  } catch {
    return null;
  }
}

/**
 * Validate research report completeness
 */
export function validateResearchReport(
  report: ResearchReport
): { valid: boolean; missing: string[] } {
  const missing: string[] = [];

  if (!report.problemDefinition || report.problemDefinition.length < 50) {
    missing.push('Problem definition (at least 50 chars)');
  }

  if (!report.targetIcp || !report.targetIcp.title) {
    missing.push('Target ICP');
  }

  if (!report.existingSolutions || report.existingSolutions.length < 2) {
    missing.push('At least 2 competitor analyses');
  }

  if (!report.agentFitScore || report.agentFitScore < 1 || report.agentFitScore > 3) {
    missing.push('Agent fit score (1-3)');
  }

  if (!report.recommendation || !['PURSUE', 'PARK', 'KILL'].includes(report.recommendation)) {
    missing.push('Recommendation (PURSUE/PARK/KILL)');
  }

  if (!report.reasoning || report.reasoning.length < 100) {
    missing.push('Reasoning (at least 100 chars)');
  }

  return {
    valid: missing.length === 0,
    missing
  };
}

/**
 * Extract ICP from research text
 */
export function extractIcpProfile(text: string): Partial<IcpProfile> {
  // This would use pattern matching or another LLM call to extract ICP
  // For now, return empty for the agent to fill
  return {};
}

/**
 * Estimate ARPU from market research
 */
export function estimateArpu(
  competitors: CompetitorAnalysis[],
  icp: IcpProfile
): number {
  // Look at competitor pricing and ICP budget
  const competitorPrices = competitors
    .map(c => {
      // Parse pricing strings like "$99/mo", "$199/seat/mo"
      const match = c.pricing.match(/\$(\d+)/);
      return match ? parseInt(match[1]) : null;
    })
    .filter((p): p is number => p !== null);

  if (competitorPrices.length === 0) {
    // Default estimate based on ICP
    if (icp.companySize.includes('enterprise')) return 500;
    if (icp.companySize.includes('mid')) return 200;
    return 100;
  }

  // Use median competitor price as baseline
  const sorted = competitorPrices.sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  return median;
}

/**
 * Calculate overall agent fit score
 */
export function calculateAgentFitScore(
  dataSurface: number,
  workflowRepeatability: number,
  agentLeverage: number
): number {
  // Average of all three dimensions, rounded
  const avg = (dataSurface + workflowRepeatability + agentLeverage) / 3;
  return Math.round(avg);
}
