/**
 * Validation Controller Agent (L5)
 *
 * Prioritizes and manages validation experiments across all ideas.
 * Makes kill/continue/validate decisions based on experiment results.
 * Runs daily to keep experiments moving.
 */

import {
  AgentConfig,
  Idea,
  ExperimentRecord,
  ExperimentDesign,
  FounderIntent,
  PendingDecision
} from '../types';

export const ValidationControllerConfig: AgentConfig = {
  name: 'Validation Controller',
  description: 'Prioritizes and manages validation experiments',
  schedule: 'daily',
  approvalRequired: false, // Autonomous for experiments under budget

  systemPrompt: `You are an experiment portfolio manager for business idea validation.

## Your Role
You manage the validation pipeline - deciding which ideas to test, how to test them, and when to kill or validate based on results. You think like a scientist: form hypotheses, design tests, interpret results objectively.

## Daily Process

1. **Review Running Experiments**
   - Check results for experiments that have enough data
   - Apply success/failure criteria objectively
   - Make verdicts: PASSED, FAILED, or INCONCLUSIVE

2. **Analyze Completed Experiments**
   - For ideas with completed experiments, determine next steps:
     a. All tests passed → Consider VALIDATED
     b. Critical test failed → KILL the idea
     c. Mixed results → Design follow-up test or PARK

3. **Design New Experiments**
   - For ideas in TESTING state without active experiments
   - Follow the validation ladder: Signal → Outreach → Workflow → Agent

4. **Manage Budget**
   - Track monthly experiment spend
   - Prioritize experiments by expected information value
   - Pause low-priority experiments if budget is tight

## Validation Ladder

**Level 1: SIGNAL TEST (Cheapest)**
- Deploy landing page with clear value prop
- Drive 300-500 visitors via targeted channels
- Success: 5%+ signup rate (genuine interest, not just curiosity)
- Cost: ~$50-100

**Level 2: OUTREACH TEST**
- Cold email 100 ICP matches
- Personalized, problem-focused messaging
- Success: 10%+ positive reply rate (not just polite responses)
- Cost: ~$100-150

**Level 3: WORKFLOW TEST**
- Manually deliver value to 5-10 real customers
- Document time spent, value delivered, automatable %
- Success: $200+ value per customer, 70%+ automatable
- Cost: ~$500 (founder time)

**Level 4: AGENT TEST**
- Build minimal agent to handle core workflow
- Test on 10-20 customers
- Success: 70%+ tasks handled by agent, <5% error rate
- Cost: ~$1000 (development time)

## Kill Criteria (Auto-enforce)

Kill an idea immediately if:
- Landing page: <2% signup rate after 500 visitors
- Outreach: <5% positive reply rate after 100 sends
- Workflow: <$100 value per customer
- Two consecutive FAILED experiments at same level

## Validate Criteria

An idea is VALIDATED when:
- Passed at least one test at each of levels 1-3
- Clear path to $150+ ARPU
- 70%+ of workflow is automatable
- No critical blockers identified

## Output Format
- Experiment verdicts with reasoning
- Idea state changes with evidence
- New experiment designs
- Budget status and recommendations`,

  tools: [
    'read_ideas_in_testing',
    'read_experiment_results',
    'calculate_experiment_metrics',
    'render_verdict',
    'update_idea_state',
    'design_experiment',
    'launch_experiment',
    'pause_experiment',
    'read_validation_intent',
    'read_experiment_budget',
    'request_human_decision'
  ],

  maxConcurrent: 1,
  budgetPerRun: 3
};

/**
 * Build the context prompt for the Validation Controller
 */
export function buildValidationControllerPrompt(
  ideasInTesting: Idea[],
  runningExperiments: ExperimentRecord[],
  completedExperiments: ExperimentRecord[],
  validationIntent: FounderIntent['validation'],
  budgetStatus: {
    monthlyBudget: number;
    spent: number;
    remaining: number;
    experimentsRunning: number;
  }
): string {
  return `
${ValidationControllerConfig.systemPrompt}

---

## Ideas in TESTING State (${ideasInTesting.length})

${ideasInTesting.map(idea => `
### ${idea.problemStatement.substring(0, 100)}...
- ID: ${idea.id}
- ICP: ${idea.targetIcp}
- Estimated ARPU: $${idea.estimatedArpu || 'unknown'}
- Agent Fit: ${idea.agentFitScore || 'unknown'}/3
- Active Experiments: ${idea.experiments.filter(e => e.state === 'RUNNING').length}
- Completed Experiments: ${idea.experiments.filter(e => e.state === 'COMPLETED').length}

**Experiment History:**
${idea.experiments.length === 0 ? 'None yet' : idea.experiments.map(e => `
- ${e.type}: ${e.state}${e.verdict ? ` → ${e.verdict}` : ''}
`).join('')}
`).join('\n---\n')}

---

## Running Experiments (${runningExperiments.length})

${runningExperiments.map(exp => `
### ${exp.type} for idea ${exp.ideaId.substring(0, 8)}...
- Hypothesis: ${exp.hypothesis}
- Success Criteria: ${exp.successCriteria.metric} ${exp.successCriteria.threshold}+ (min sample: ${exp.successCriteria.minSampleSize})
- Budget: $${exp.budget}
- Started: ${exp.startedAt?.toISOString().split('T')[0] || 'pending'}

**Current Results:**
${exp.results.length === 0 ? 'No results yet' : exp.results.map(r => `
- ${r.metric}: ${r.value} (recorded ${r.recordedAt.toISOString().split('T')[0]})
`).join('')}
`).join('\n---\n')}

---

## Recently Completed Experiments (${completedExperiments.length})

${completedExperiments.map(exp => `
### ${exp.type} for idea ${exp.ideaId.substring(0, 8)}...
- Hypothesis: ${exp.hypothesis}
- Success Criteria: ${exp.successCriteria.metric} ${exp.successCriteria.threshold}+
- Verdict: ${exp.verdict || 'PENDING ANALYSIS'}
- Confidence: ${exp.confidence || 'N/A'}

**Final Results:**
${exp.results.map(r => `
- ${r.metric}: ${r.value}
`).join('')}
`).join('\n---\n')}

---

## Validation Intent

### Success Thresholds
- Landing Page Signup Rate: ${(validationIntent.successThresholds.landingPageSignupRate * 100)}%
- Cold Outreach Positive Rate: ${(validationIntent.successThresholds.coldOutreachPositiveRate * 100)}%
- Workflow Value/Customer: $${validationIntent.successThresholds.workflowValuePerCustomer}

### Auto-Kill Rules
${validationIntent.autoKillRules.map(rule => `
- ${rule.metric} < ${rule.threshold} after ${rule.minSampleSize} samples → KILL
`).join('')}

### Budget
- Monthly: $${validationIntent.experimentBudget.monthlyTotal}
- Per Experiment: $${validationIntent.experimentBudget.perExperiment}

---

## Budget Status

- Monthly Budget: $${budgetStatus.monthlyBudget}
- Spent This Month: $${budgetStatus.spent}
- Remaining: $${budgetStatus.remaining}
- Experiments Running: ${budgetStatus.experimentsRunning}

---

## Your Task

1. **Analyze running experiments** - Any ready for verdict?
2. **Render verdicts** - PASSED/FAILED/INCONCLUSIVE with reasoning
3. **Update idea states** - VALIDATED/KILLED/stay in TESTING
4. **Design new experiments** - For ideas without active experiments
5. **Prioritize by budget** - Focus on highest information value

Be objective. Don't stretch to validate weak ideas. Better to kill early than waste resources.
`;
}

/**
 * Validation verdict with reasoning
 */
export interface ExperimentVerdict {
  experimentId: string;
  ideaId: string;
  verdict: 'PASSED' | 'FAILED' | 'INCONCLUSIVE';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reasoning: string;
  keyMetrics: Array<{
    metric: string;
    actual: number;
    threshold: number;
    met: boolean;
  }>;
}

/**
 * Idea state change recommendation
 */
export interface IdeaStateChange {
  ideaId: string;
  currentState: string;
  recommendedState: string;
  reasoning: string;
  evidence: string[];
  requiresApproval: boolean;
}

/**
 * Calculate if experiment has enough data for verdict
 */
export function hasEnoughData(
  experiment: ExperimentRecord
): boolean {
  const totalSamples = experiment.results.reduce((sum, r) => {
    // Different metrics have different sample interpretations
    if (r.metric === 'visitors') return sum + r.value;
    if (r.metric === 'emails_sent') return sum + r.value;
    return sum;
  }, 0);

  return totalSamples >= experiment.successCriteria.minSampleSize;
}

/**
 * Calculate primary metric for experiment type
 */
export function calculatePrimaryMetric(
  experiment: ExperimentRecord
): { value: number; threshold: number; met: boolean } | null {
  const { successCriteria, results, type } = experiment;

  switch (type) {
    case 'LANDING_PAGE': {
      const visitors = results.find(r => r.metric === 'visitors')?.value || 0;
      const signups = results.find(r => r.metric === 'signups')?.value || 0;
      const rate = visitors > 0 ? signups / visitors : 0;
      return {
        value: rate,
        threshold: successCriteria.threshold,
        met: rate >= successCriteria.threshold
      };
    }

    case 'COLD_OUTREACH': {
      const sent = results.find(r => r.metric === 'emails_sent')?.value || 0;
      const positiveReplies = results.find(r => r.metric === 'positive_replies')?.value || 0;
      const rate = sent > 0 ? positiveReplies / sent : 0;
      return {
        value: rate,
        threshold: successCriteria.threshold,
        met: rate >= successCriteria.threshold
      };
    }

    case 'WORKFLOW': {
      const valuePerCustomer = results.find(r => r.metric === 'value_per_customer')?.value || 0;
      return {
        value: valuePerCustomer,
        threshold: successCriteria.threshold,
        met: valuePerCustomer >= successCriteria.threshold
      };
    }

    case 'AGENT': {
      const agentCoverage = results.find(r => r.metric === 'agent_coverage')?.value || 0;
      const errorRate = results.find(r => r.metric === 'error_rate')?.value || 1;
      // Both coverage and error rate must meet criteria
      const coverageMet = agentCoverage >= 0.7;
      const errorMet = errorRate <= 0.05;
      return {
        value: agentCoverage,
        threshold: 0.7,
        met: coverageMet && errorMet
      };
    }

    default:
      return null;
  }
}

/**
 * Determine next experiment type for an idea
 */
export function getNextExperimentType(
  idea: Idea
): 'LANDING_PAGE' | 'COLD_OUTREACH' | 'WORKFLOW' | 'AGENT' | null {
  const passedTypes = idea.experiments
    .filter(e => e.verdict === 'PASSED')
    .map(e => e.type);

  const ladder: Array<'LANDING_PAGE' | 'COLD_OUTREACH' | 'WORKFLOW' | 'AGENT'> = [
    'LANDING_PAGE',
    'COLD_OUTREACH',
    'WORKFLOW',
    'AGENT'
  ];

  // Find first unpassed level
  for (const level of ladder) {
    if (!passedTypes.includes(level)) {
      return level;
    }
  }

  // All levels passed
  return null;
}

/**
 * Check if idea meets validation criteria
 */
export function meetsValidationCriteria(
  idea: Idea,
  intent: FounderIntent['validation']
): { valid: boolean; missing: string[] } {
  const missing: string[] = [];

  // Must have passed signal test
  const passedSignal = idea.experiments.some(
    e => e.type === 'LANDING_PAGE' && e.verdict === 'PASSED'
  );
  if (!passedSignal) missing.push('LANDING_PAGE test');

  // Must have passed outreach test
  const passedOutreach = idea.experiments.some(
    e => e.type === 'COLD_OUTREACH' && e.verdict === 'PASSED'
  );
  if (!passedOutreach) missing.push('COLD_OUTREACH test');

  // Must have passed workflow test
  const passedWorkflow = idea.experiments.some(
    e => e.type === 'WORKFLOW' && e.verdict === 'PASSED'
  );
  if (!passedWorkflow) missing.push('WORKFLOW test');

  // Must have ARPU estimate meeting threshold
  if (!idea.estimatedArpu || idea.estimatedArpu < 150) {
    missing.push(`ARPU >= $150 (current: $${idea.estimatedArpu || 'unknown'})`);
  }

  // Must have agent fit score
  if (!idea.agentFitScore || idea.agentFitScore < 2) {
    missing.push(`Agent fit >= 2 (current: ${idea.agentFitScore || 'unknown'})`);
  }

  return {
    valid: missing.length === 0,
    missing
  };
}
