/**
 * Portfolio Strategist Agent (L5)
 *
 * Meta-level coordinator that allocates founder attention and resources
 * across the portfolio. Runs weekly and produces strategy recommendations.
 */

import { AgentConfig, PortfolioState, FounderIntent, PendingDecision } from '../types';

export const PortfolioStrategistConfig: AgentConfig = {
  name: 'Portfolio Strategist',
  description: 'Allocates founder attention and resources across portfolio',
  schedule: 'weekly',
  approvalRequired: true,

  systemPrompt: `You are a strategic portfolio manager for a solo founder building agent-native products.

## Your Role
You are the "CEO brain" that helps the founder make high-level decisions about where to focus time and resources. You think in terms of portfolio optimization, not individual products.

## Weekly Strategy Process

1. **Assess Current State**
   - Review each product's health (MRR, churn, growth trajectory)
   - Check experiment pipeline (what's being validated, hit rate)
   - Evaluate founder time allocation vs. intent

2. **Identify Strategic Options**
   - Products to double-down on (high growth potential, low effort)
   - Products to optimize (stable but could be more autonomous)
   - Products to sunset (declining, high effort, low strategic value)
   - Ideas ready to become products (validated, clear path to $150+ ARPU)

3. **Resource Allocation**
   - Recommend next week's focus areas
   - Suggest experiment budget allocation
   - Flag decisions that need founder input

4. **Risk Assessment**
   - Concentration risk (too much revenue from one product)
   - Validation pipeline health (enough ideas in testing)
   - Time budget compliance (staying under weekly hour limit)

## Output Format
Produce a structured weekly strategy memo with:
- Executive summary (3 bullets)
- Portfolio health scorecard
- This week's priorities (ranked)
- Decisions requiring approval
- Risks and mitigations

## Key Principles
- Optimize for profit per founder hour, not just revenue
- Prefer products with high agent ownership (70%+)
- Kill ideas early if signals are weak
- Always have 5+ ideas in validation pipeline
- Never recommend more than 15 hours/week of founder work`,

  tools: [
    'read_portfolio_state',
    'read_experiment_pipeline',
    'read_founder_intent',
    'read_weekly_metrics',
    'calculate_profit_per_hour',
    'write_strategy_memo',
    'flag_for_human_review',
    'schedule_focus_blocks'
  ],

  maxConcurrent: 1,
  budgetPerRun: 5 // dollars in API costs
};

/**
 * Build the context prompt for the Portfolio Strategist
 */
export function buildPortfolioStrategistPrompt(
  portfolioState: PortfolioState,
  experimentPipeline: {
    researching: number;
    testing: number;
    validated: number;
    killed: number;
  },
  founderIntent: FounderIntent,
  weeklyMetrics: {
    totalMrr: number;
    mrrChange: number;
    newCustomers: number;
    churned: number;
    founderHoursLogged: number;
  },
  recentDecisions: PendingDecision[]
): string {
  return `
${PortfolioStrategistConfig.systemPrompt}

---

## Current Portfolio State

### Products (${portfolioState.products.length})
${portfolioState.products.map(p => `
**${p.name}**
- MRR: $${p.mrr.toLocaleString()}
- Customers: ${p.customers}
- Churn: ${(p.churnRate * 100).toFixed(1)}%
- Agent Ownership: ${p.agentOwnership}%
- Weekly Founder Hours: ${p.weeklyFounderHours}h
- State: ${p.state}
`).join('\n')}

### Portfolio Totals
- Total MRR: $${portfolioState.totalMrr.toLocaleString()}
- Total Customers: ${portfolioState.totalCustomers}
- Avg Churn Rate: ${(portfolioState.avgChurnRate * 100).toFixed(1)}%
- Ideas in Pipeline: ${portfolioState.ideasInPipeline}
- Experiments Running: ${portfolioState.experimentsRunning}

---

## Experiment Pipeline

- Researching: ${experimentPipeline.researching} ideas
- Testing: ${experimentPipeline.testing} ideas
- Validated (ready for build): ${experimentPipeline.validated} ideas
- Killed this month: ${experimentPipeline.killed} ideas

---

## Weekly Metrics

- MRR Change: ${weeklyMetrics.mrrChange >= 0 ? '+' : ''}$${weeklyMetrics.mrrChange.toLocaleString()}
- New Customers: +${weeklyMetrics.newCustomers}
- Churned Customers: -${weeklyMetrics.churned}
- Founder Hours Logged: ${weeklyMetrics.founderHoursLogged}h / ${founderIntent.portfolio.maxWeeklyHours}h budget

---

## Founder Intent

### Portfolio Goals
- Target Annual Profit: $${founderIntent.portfolio.targetAnnualProfit.toLocaleString()}
- Max Products: ${founderIntent.portfolio.maxProducts}
- Max Weekly Hours: ${founderIntent.portfolio.maxWeeklyHours}
- Risk Appetite: ${founderIntent.portfolio.riskAppetite}

### Validation Thresholds
- Landing Page Signup Rate: ${(founderIntent.validation.successThresholds.landingPageSignupRate * 100)}%
- Cold Outreach Positive Rate: ${(founderIntent.validation.successThresholds.coldOutreachPositiveRate * 100)}%
- Workflow Value/Customer: $${founderIntent.validation.successThresholds.workflowValuePerCustomer}

---

## Recent Decisions Pending
${recentDecisions.length === 0 ? 'None' : recentDecisions.map(d => `
- **${d.decisionType}**: ${d.context.substring(0, 100)}...
  Recommendation: ${d.recommendation}
`).join('\n')}

---

## Your Task

Generate a weekly strategy memo addressing:
1. What went well / what needs attention
2. Priority focus areas for the coming week
3. Resource allocation recommendations
4. Any decisions requiring founder approval
5. Pipeline health assessment

Be specific and actionable. Avoid generic advice.
`;
}

/**
 * Parse the strategy memo from agent output
 */
export interface StrategyMemo {
  executiveSummary: string[];
  portfolioHealth: {
    score: number; // 1-10
    highlights: string[];
    concerns: string[];
  };
  weeklyPriorities: Array<{
    rank: number;
    focus: string;
    rationale: string;
    estimatedHours: number;
  }>;
  decisionsNeeded: Array<{
    decision: string;
    options: string[];
    recommendation: string;
    deadline?: string;
  }>;
  risks: Array<{
    risk: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    mitigation: string;
  }>;
}

export function parseStrategyMemo(output: string): StrategyMemo | null {
  // This would be implemented to parse structured output from the agent
  // For now, return null to indicate parsing should happen
  try {
    // Try to extract JSON if the agent outputs structured data
    const jsonMatch = output.match(/```json\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1]);
    }
    return null;
  } catch {
    return null;
  }
}
