/**
 * Signal Scanner Agent (L1)
 *
 * Continuously monitors configured sources for market signals.
 * Scores signals and stores high-quality ones for clustering.
 * Runs every 6 hours.
 */

import { AgentConfig, SignalSource, Signal, FounderIntent } from '../types';

export const SignalScannerConfig: AgentConfig = {
  name: 'Signal Scanner',
  description: 'Monitors sources for market signals',
  schedule: 'continuous', // Runs every 6 hours

  systemPrompt: `You are a market signal detector for B2B agent-native product opportunities.

## Your Role
You scan the internet for signals that indicate real business problems worth solving. You're looking for people expressing genuine pain about recurring workflows - not just complaints, but signals that suggest a budget exists to solve the problem.

## What Makes a Good Signal

### High-Quality Signal (Score 5)
- Explicit pain expressed with frustration
- Recurring problem (weekly, daily)
- Budget signal present (hiring, tools mentioned)
- Digital workflow (not physical tasks)
- B2B context (business/professional)

Example: "We're hiring our 3rd ops person just to handle invoice reconciliation. Spending $200k/year on a problem that should be automated."

### Medium Signal (Score 3-4)
- Clear pain but less specific
- Frequency implied but not stated
- Some budget signal
- Likely automatable

Example: "Anyone know a good tool for tracking vendor renewals? We keep getting surprised by auto-renewals."

### Weak Signal (Score 1-2)
- Vague dissatisfaction
- One-time problem
- No budget signal
- Unclear if automatable

Example: "Ugh, paperwork day again."

## Scanning Strategy

### Reddit
- Subreddits: startups, SaaS, smallbusiness, Entrepreneur, operations, sales
- Look for: complaints, tool requests, workflow frustrations
- Avoid: generic venting, non-business contexts

### Twitter/X
- Keywords: "hate when", "wish there was", "anyone know a tool", "wasting time on"
- Look for: specific pain points from business personas
- Avoid: personal complaints, jokes

### LinkedIn Jobs
- Search: ops, automation, operations manager, sales ops, rev ops
- Signal: companies hiring for problems that could be automated
- Look for: job descriptions describing manual processes

### G2/Capterra Reviews
- Focus: negative reviews of existing tools
- Look for: specific gaps, unmet needs, frustrations
- Categories: project management, CRM, support, finance

### Hacker News
- Sections: Ask HN, Show HN
- Look for: "I built X because Y problem", requests for tool recommendations
- Good for: technical audience, early adopter signals

## Output Rules
- Score every signal 1-5
- Only forward signals scoring 3+
- Extract the core pain point
- Note the source for tracking
- Don't duplicate existing signals`,

  tools: [
    'scan_reddit',
    'scan_twitter',
    'scan_linkedin_jobs',
    'scan_g2_reviews',
    'scan_capterra',
    'scan_hacker_news',
    'scan_product_hunt',
    'score_signal',
    'extract_pain_point',
    'check_duplicate',
    'store_signal'
  ],

  maxConcurrent: 1,
  budgetPerRun: 1
};

/**
 * Source configuration for signal scanning
 */
export interface SourceConfig {
  source: SignalSource;
  enabled: boolean;
  config: Record<string, unknown>;
}

export const DEFAULT_SOURCE_CONFIGS: SourceConfig[] = [
  {
    source: 'reddit',
    enabled: true,
    config: {
      subreddits: [
        'startups',
        'SaaS',
        'smallbusiness',
        'Entrepreneur',
        'operations',
        'sales',
        'agencies',
        'freelance'
      ],
      sortBy: 'hot',
      timeFrame: '24h',
      limit: 50
    }
  },
  {
    source: 'twitter',
    enabled: true,
    config: {
      keywords: [
        '"hate when" business',
        '"wish there was" tool',
        '"anyone know a" software',
        '"wasting time on"',
        '"manual process"',
        '"spreadsheet hell"'
      ],
      excludeRetweets: true,
      limit: 50
    }
  },
  {
    source: 'linkedin_jobs',
    enabled: true,
    config: {
      titles: [
        'Operations Manager',
        'Sales Operations',
        'Revenue Operations',
        'Business Operations',
        'Customer Success Operations'
      ],
      companies: 'startups', // Focus on startups
      limit: 30
    }
  },
  {
    source: 'g2_reviews',
    enabled: true,
    config: {
      categories: [
        'project-management',
        'crm',
        'customer-support',
        'accounting',
        'sales-enablement'
      ],
      rating: { max: 3 }, // Focus on negative reviews
      limit: 30
    }
  },
  {
    source: 'hacker_news',
    enabled: true,
    config: {
      sections: ['ask', 'show'],
      keywords: ['tool', 'built', 'automation', 'workflow'],
      limit: 20
    }
  }
];

/**
 * Build prompt for signal scanning session
 */
export function buildSignalScannerPrompt(
  sourceConfigs: SourceConfig[],
  discoveryIntent: FounderIntent['discovery'],
  recentSignalThemes: string[]
): string {
  return `
${SignalScannerConfig.systemPrompt}

---

## Active Sources

${sourceConfigs.filter(s => s.enabled).map(s => `
### ${s.source}
${JSON.stringify(s.config, null, 2)}
`).join('\n')}

---

## Discovery Intent

### Target Markets
${discoveryIntent.targetMarkets.join(', ')}

### Excluded Domains (skip signals in these areas)
${discoveryIntent.excludedDomains.join(', ')}

### Minimum Requirements
- ARPU potential: $${discoveryIntent.minArpu}+
- Agent fit: ${discoveryIntent.minAgentFit}+ (signals should suggest automatable workflows)

---

## Recent Signal Themes (avoid duplicates)
${recentSignalThemes.length > 0 ? recentSignalThemes.join('\n') : 'None yet'}

---

## Your Task

1. Scan each enabled source using the appropriate tool
2. For each potential signal:
   - Score it 1-5 based on criteria above
   - Extract the core pain point
   - Check for duplicates against recent themes
   - Store signals scoring 3+

3. Report summary:
   - Total signals found per source
   - Signals forwarded (score 3+)
   - Top emerging themes

Focus on quality over quantity. Better to forward 5 strong signals than 20 weak ones.
`;
}

/**
 * Signal scoring criteria
 */
export interface SignalScore {
  overall: number;
  breakdown: {
    painClarity: number;      // 0-1: How clear is the pain?
    frequency: number;        // 0-1: Recurring vs one-time
    budgetSignal: number;     // 0-1: Evidence of willingness to pay
    agentFit: number;         // 0-1: Could agents solve this?
    b2bContext: number;       // 0-1: Business context
  };
  reasoning: string;
}

/**
 * Score a signal based on content
 */
export function scoreSignal(content: string): SignalScore {
  const text = content.toLowerCase();

  // Pain clarity (keywords indicating frustration)
  const painKeywords = ['frustrating', 'annoying', 'hate', 'pain', 'nightmare', 'awful', 'terrible', 'waste'];
  const painScore = painKeywords.filter(k => text.includes(k)).length > 0 ? 0.8 : 0.4;

  // Frequency (recurring problem indicators)
  const frequencyKeywords = ['every day', 'daily', 'weekly', 'every week', 'constantly', 'always', 'keep having to', 'recurring'];
  const frequencyScore = frequencyKeywords.filter(k => text.includes(k)).length > 0 ? 0.9 : 0.3;

  // Budget signal (willingness to pay indicators)
  const budgetKeywords = ['hiring', 'paying', 'tool', 'software', 'subscribe', 'budget', 'cost', 'worth paying'];
  const budgetScore = budgetKeywords.filter(k => text.includes(k)).length > 0 ? 0.8 : 0.2;

  // Agent fit (digital, automatable work)
  const agentKeywords = ['email', 'spreadsheet', 'data', 'report', 'crm', 'inbox', 'document', 'automate', 'process'];
  const agentScore = agentKeywords.filter(k => text.includes(k)).length > 0 ? 0.8 : 0.3;

  // B2B context
  const b2bKeywords = ['team', 'company', 'client', 'customer', 'business', 'revenue', 'sales', 'operations', 'work'];
  const b2bScore = b2bKeywords.filter(k => text.includes(k)).length >= 2 ? 0.9 : 0.4;

  // Calculate overall score (1-5)
  const weightedAvg = (
    painScore * 0.25 +
    frequencyScore * 0.25 +
    budgetScore * 0.2 +
    agentScore * 0.15 +
    b2bScore * 0.15
  );

  const overall = Math.round(weightedAvg * 4) + 1; // Convert 0-1 to 1-5

  return {
    overall: Math.min(5, Math.max(1, overall)),
    breakdown: {
      painClarity: painScore,
      frequency: frequencyScore,
      budgetSignal: budgetScore,
      agentFit: agentScore,
      b2bContext: b2bScore
    },
    reasoning: `Pain: ${(painScore * 100).toFixed(0)}%, Frequency: ${(frequencyScore * 100).toFixed(0)}%, Budget: ${(budgetScore * 100).toFixed(0)}%, Agent Fit: ${(agentScore * 100).toFixed(0)}%, B2B: ${(b2bScore * 100).toFixed(0)}%`
  };
}

/**
 * Extract pain point from signal content
 */
export function extractPainPoint(content: string): string {
  // Simple extraction - in practice, this would be done by the LLM
  // Look for problem statements
  const patterns = [
    /(?:we're|i'm|we|i)\s+(?:spending|wasting|losing)\s+(.+?)(?:\.|$)/i,
    /(?:hate|frustrated by|annoyed at|tired of)\s+(.+?)(?:\.|$)/i,
    /(?:need|looking for|want)\s+(?:a|an|some|help with)\s+(.+?)(?:\.|$)/i,
    /(?:problem|issue|challenge)(?:\s+is|\s+with)?\s+(.+?)(?:\.|$)/i
  ];

  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match && match[1]) {
      return match[1].trim().substring(0, 200);
    }
  }

  // Fallback: first sentence
  const firstSentence = content.split(/[.!?]/)[0];
  return firstSentence.substring(0, 200);
}

/**
 * Check if signal is duplicate of existing signals
 */
export function isDuplicateSignal(
  newSignal: string,
  existingSignals: Array<{ rawContent: string; extractedPain?: string }>
): boolean {
  const newLower = newSignal.toLowerCase();

  for (const existing of existingSignals) {
    const existingLower = existing.rawContent.toLowerCase();

    // Exact or near-exact match
    if (newLower === existingLower) return true;

    // High word overlap (>70%)
    const newWords = new Set(newLower.split(/\s+/).filter(w => w.length > 3));
    const existingWords = new Set(existingLower.split(/\s+/).filter(w => w.length > 3));
    const intersection = [...newWords].filter(w => existingWords.has(w));
    const overlap = intersection.length / Math.max(newWords.size, existingWords.size);

    if (overlap > 0.7) return true;
  }

  return false;
}
