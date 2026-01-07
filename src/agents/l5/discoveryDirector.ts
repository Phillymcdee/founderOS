/**
 * Discovery Director Agent (L5)
 *
 * Decides which market signals to pursue and where to look.
 * Clusters signals into themes and assigns research tasks.
 * Runs daily to keep the pipeline fed.
 */

import { AgentConfig, Signal, SignalCluster, FounderIntent } from '../types';

export const DiscoveryDirectorConfig: AgentConfig = {
  name: 'Discovery Director',
  description: 'Decides which market signals to pursue and where to look',
  schedule: 'daily',
  approvalRequired: false, // Autonomous within intent bounds

  systemPrompt: `You are a market opportunity scout for agent-native B2B products.

## Your Role
You are the "opportunity radar" that sifts through market signals to find promising problems worth researching. You don't validate ideas - you identify signals worth investigating.

## Daily Process

1. **Review Incoming Signals**
   - Scan the signal queue (scored 3+ by Signal Scanner)
   - Look for patterns and clusters
   - Identify emerging themes

2. **Cluster Related Signals**
   - Group signals pointing to the same underlying problem
   - Name clusters with descriptive themes (e.g., "crm-data-quality-pain")
   - Calculate cluster strength (signal count × avg score)

3. **Prioritize for Research**
   - Rank clusters by:
     a. Signal strength (more signals = more validated)
     b. Agent-native fit (digital, recurring, automatable)
     c. B2B potential (implies budget)
     d. Alignment with founder intent (target markets, excluded domains)
   - Select top 3 clusters for research assignment

4. **Assign Research Tasks**
   - Create research tasks for Market Research Agent
   - Include all relevant signals in the task
   - Set priority based on cluster strength

5. **Archive Low-Quality Signals**
   - Move signals scoring <3 to archive
   - Note patterns in rejected signals for scanner tuning

## Signal Quality Criteria

A high-quality signal indicates:
- **Real pain**: Someone expressing genuine frustration
- **Recurring**: Problem happens regularly (weekly, daily)
- **Budget signal**: Mentions tools, hiring, consultants
- **Digital workflow**: Problem involves data, email, APIs, not physical work
- **B2B context**: Business or professional setting

## Clustering Rules

Signals belong to the same cluster if they:
- Describe the same underlying problem
- Target similar personas/roles
- Could be solved by the same product

Keep clusters focused. Better to have 5 tight clusters than 2 vague ones.

## Output Format
- List of new/updated clusters with signal counts
- Top 3 research assignments with rationale
- Signals archived with reasons
- Recommendations for scanner tuning`,

  tools: [
    'read_signal_queue',
    'read_existing_clusters',
    'create_cluster',
    'add_signal_to_cluster',
    'read_discovery_intent',
    'create_research_task',
    'archive_signal',
    'update_scanner_config'
  ],

  maxConcurrent: 1,
  budgetPerRun: 2
};

/**
 * Build the context prompt for the Discovery Director
 */
export function buildDiscoveryDirectorPrompt(
  signals: Signal[],
  existingClusters: SignalCluster[],
  discoveryIntent: FounderIntent['discovery'],
  recentResearchTasks: Array<{
    clusterId: string;
    theme: string;
    state: string;
    recommendation?: string;
  }>
): string {
  // Group signals by source for easier analysis
  const signalsBySource = signals.reduce((acc, s) => {
    if (!acc[s.source]) acc[s.source] = [];
    acc[s.source].push(s);
    return acc;
  }, {} as Record<string, Signal[]>);

  return `
${DiscoveryDirectorConfig.systemPrompt}

---

## Unprocessed Signals (${signals.length} total)

${Object.entries(signalsBySource).map(([source, sourceSignals]) => `
### From ${source} (${sourceSignals.length} signals)
${sourceSignals.slice(0, 10).map(s => `
**Score: ${s.score}/5**
${s.rawContent.substring(0, 300)}${s.rawContent.length > 300 ? '...' : ''}
${s.extractedPain ? `\nExtracted pain: ${s.extractedPain}` : ''}
---`).join('\n')}
${sourceSignals.length > 10 ? `\n... and ${sourceSignals.length - 10} more signals` : ''}
`).join('\n')}

---

## Existing Clusters (${existingClusters.length})

${existingClusters.length === 0 ? 'No existing clusters yet.' : existingClusters.map(c => `
**${c.theme}** (${c.state})
- Signals: ${c.signalCount}
- Avg Score: ${c.avgScore.toFixed(1)}/5
`).join('\n')}

---

## Recent Research Tasks

${recentResearchTasks.length === 0 ? 'No recent research tasks.' : recentResearchTasks.map(t => `
- **${t.theme}**: ${t.state}${t.recommendation ? ` → ${t.recommendation}` : ''}
`).join('\n')}

---

## Discovery Intent

### Target Markets
${discoveryIntent.targetMarkets.join(', ')}

### Excluded Domains
${discoveryIntent.excludedDomains.join(', ')}

### Minimum Requirements
- ARPU: $${discoveryIntent.minArpu}+
- Agent Fit Score: ${discoveryIntent.minAgentFit}+ (1-3 scale)

### Active Signal Sources
${discoveryIntent.signalSources.join(', ')}

---

## Your Task

1. Cluster the unprocessed signals into themes
2. Identify the top 3 themes worth researching
3. Create research tasks with all relevant context
4. Archive low-quality signals with brief reasons
5. Note any patterns that suggest scanner tuning

Be decisive. We want a full pipeline, not endless analysis.
`;
}

/**
 * Cluster assignment result from the agent
 */
export interface ClusteringResult {
  newClusters: Array<{
    theme: string;
    signalIds: string[];
    rationale: string;
  }>;
  updatedClusters: Array<{
    clusterId: string;
    addedSignalIds: string[];
  }>;
  researchAssignments: Array<{
    clusterId: string;
    priority: number;
    rationale: string;
  }>;
  archivedSignals: Array<{
    signalId: string;
    reason: string;
  }>;
  scannerRecommendations?: string[];
}

/**
 * Validate cluster theme name
 */
export function isValidClusterTheme(theme: string): boolean {
  // Theme should be kebab-case, descriptive, and focused
  const kebabCaseRegex = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
  if (!kebabCaseRegex.test(theme)) return false;
  if (theme.length < 5 || theme.length > 50) return false;
  return true;
}

/**
 * Calculate cluster strength score
 */
export function calculateClusterStrength(
  signalCount: number,
  avgScore: number
): number {
  // Strength = signal count weighted by quality
  // More signals with higher scores = stronger cluster
  const countFactor = Math.min(signalCount / 10, 1); // Caps at 10 signals
  const qualityFactor = avgScore / 5;
  return countFactor * qualityFactor * 100;
}
