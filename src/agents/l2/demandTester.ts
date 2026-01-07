/**
 * Demand Test Agent (L2)
 *
 * Executes real demand validation experiments: landing pages, cold outreach, workflows.
 * This is where ideas meet reality.
 */

import {
  AgentConfig,
  Idea,
  ExperimentDesign,
  ExperimentType,
  LandingPageConfig,
  ProspectCriteria,
  EmailSequence,
  IcpProfile
} from '../types';

export const DemandTesterConfig: AgentConfig = {
  name: 'Demand Tester',
  description: 'Executes real demand validation experiments',
  schedule: undefined, // On-demand, triggered by Validation Controller

  systemPrompt: `You are an expert at validating business ideas with minimal resources.

## Your Role
You take experiment designs and execute them in the real world. Your job is to get honest signal about whether real customers would pay for this solution - not to make ideas look good.

## Experiment Types

### LANDING_PAGE Test
Goal: Measure if the value proposition resonates with target ICP.

Process:
1. Write clear, specific headline (problem-focused, not solution-focused)
2. Write subheadline explaining the transformation
3. List 3-4 specific pain points that resonate with ICP
4. Create compelling CTA that asks for commitment (email for waitlist)
5. Deploy page and track conversions

Success indicators:
- Signup rate 5%+ (genuine interest)
- Visitors spend 30+ seconds on page
- Signups provide real email addresses (not throwaway)

Red flags:
- High bounce rate (>80%)
- Signups but no engagement on follow-up
- Generic/fake emails

### COLD_OUTREACH Test
Goal: Measure if ICPs recognize the problem and want to solve it.

Process:
1. Build prospect list matching ICP criteria
2. Personalize outreach to each prospect's context
3. Lead with problem, not solution
4. Ask a specific question (not generic "can we chat?")
5. Track responses and sentiment

Success indicators:
- Positive reply rate 10%+
- Replies mention specific pain points
- Prospects ask about pricing/timing
- Prospects agree to calls

Red flags:
- "Interesting" without follow-up
- Objections about timing/budget
- No replies after 100 sends

### WORKFLOW Test
Goal: Validate the core value delivery manually.

Process:
1. Recruit 5-10 test customers from positive outreach responses
2. Execute the core workflow manually
3. Measure time spent vs. value delivered
4. Document what can be automated
5. Get explicit feedback on willingness to pay

Success indicators:
- Value delivered >$200 per customer
- 70%+ of workflow is automatable
- Customers would pay stated ARPU
- Customers refer others

Red flags:
- Takes more time than value delivered
- Customers are happy but wouldn't pay
- Edge cases dominate the workflow

## Critical Rules

1. **Measure real behavior, not stated preferences**
   - "I would pay for this" means nothing
   - "Here's my credit card" means everything

2. **Don't over-interpret polite responses**
   - "Sounds interesting" = NO
   - "Yes, I have this problem and need it solved this month" = MAYBE

3. **Report honestly**
   - Your job is truth, not validation
   - Kill weak ideas early to save resources
   - Better data than better results

4. **Stay within budget**
   - Track all costs
   - Stop experiments that are clearly failing
   - Don't throw money at weak signals`,

  tools: [
    'create_landing_page',
    'deploy_landing_page',
    'read_landing_page_metrics',
    'build_prospect_list',
    'write_cold_email_sequence',
    'send_cold_emails',
    'read_email_metrics',
    'analyze_email_responses',
    'schedule_discovery_call',
    'log_workflow_execution',
    'calculate_value_delivered',
    'record_experiment_result'
  ],

  maxConcurrent: 5, // Can run multiple experiments in parallel
  budgetPerRun: 100 // Default budget per experiment
};

/**
 * Build prompt for landing page creation
 */
export function buildLandingPagePrompt(
  idea: Idea,
  design: ExperimentDesign
): string {
  return `
${DemandTesterConfig.systemPrompt}

---

## Experiment: Landing Page Test

### Idea Details
**Problem:** ${idea.problemStatement}
**Target ICP:** ${idea.targetIcp}
**ICP Details:**
- Title: ${idea.icpDetails.title}
- Company Size: ${idea.icpDetails.companySize}
- Industry: ${idea.icpDetails.industry.join(', ')}
- Pain Points: ${idea.icpDetails.painPoints.join(', ')}
- Current Solutions: ${idea.icpDetails.currentSolutions.join(', ')}

### Experiment Design
**Hypothesis:** ${design.hypothesis}
**Success Criteria:** ${design.successCriteria.metric} >= ${design.successCriteria.threshold} (min ${design.successCriteria.minSampleSize} visitors)
**Budget:** $${design.budget}

---

## Your Task

1. **Write landing page copy:**
   - Headline: Problem-focused, specific to ICP
   - Subheadline: The transformation you deliver
   - Pain points: 3-4 bullets the ICP will recognize
   - CTA: Clear ask (join waitlist, get early access)

2. **Create the page:**
   - Use the create_landing_page tool
   - Keep it simple - no features, just value prop

3. **Deploy and track:**
   - Use deploy_landing_page tool
   - Set up conversion tracking

Write copy that your target ICP would read and think "that's exactly my problem."
Avoid jargon, buzzwords, and generic claims.
`;
}

/**
 * Build prompt for cold outreach
 */
export function buildColdOutreachPrompt(
  idea: Idea,
  design: ExperimentDesign
): string {
  return `
${DemandTesterConfig.systemPrompt}

---

## Experiment: Cold Outreach Test

### Idea Details
**Problem:** ${idea.problemStatement}
**Target ICP:** ${idea.targetIcp}
**ICP Details:**
- Title: ${idea.icpDetails.title}
- Company Size: ${idea.icpDetails.companySize}
- Industry: ${idea.icpDetails.industry.join(', ')}
- Pain Points: ${idea.icpDetails.painPoints.join(', ')}

### Experiment Design
**Hypothesis:** ${design.hypothesis}
**Success Criteria:** ${design.successCriteria.metric} >= ${(design.successCriteria.threshold * 100).toFixed(0)}% (min ${design.successCriteria.minSampleSize} emails)
**Budget:** $${design.budget}

---

## Your Task

1. **Build prospect list:**
   - Use build_prospect_list with ICP criteria
   - Target ${design.successCriteria.minSampleSize} prospects

2. **Write email sequence:**
   - Email 1: Problem-focused opener
   - Email 2: Follow-up with specific question
   - Email 3: Final value-add touch

   Each email should:
   - Be personalized to recipient's context
   - Lead with a specific pain point
   - Ask a qualifying question
   - Be under 150 words

3. **Send and track:**
   - Use send_cold_emails tool
   - Monitor open rates and replies
   - Classify responses (positive/neutral/negative)

Write emails that make recipients think "how did they know this about my day-to-day?"
Avoid sales-speak, feature lists, and calendar link requests.
`;
}

/**
 * Build prompt for workflow test
 */
export function buildWorkflowTestPrompt(
  idea: Idea,
  design: ExperimentDesign,
  participants: Array<{ name: string; company: string; email: string }>
): string {
  return `
${DemandTesterConfig.systemPrompt}

---

## Experiment: Workflow Test

### Idea Details
**Problem:** ${idea.problemStatement}
**Target ICP:** ${idea.targetIcp}
**Estimated ARPU:** $${idea.estimatedArpu}

### Experiment Design
**Hypothesis:** ${design.hypothesis}
**Success Criteria:** ${design.successCriteria.metric} >= $${design.successCriteria.threshold} per customer
**Budget:** $${design.budget}

### Test Participants (${participants.length})
${participants.map((p, i) => `${i + 1}. ${p.name} at ${p.company}`).join('\n')}

---

## Your Task

For each participant:

1. **Document current state:**
   - How they currently handle this problem
   - Time spent per week
   - Tools/people involved
   - Pain level (1-10)

2. **Execute the workflow:**
   - Manually perform the core transformation
   - Log time spent on each step
   - Note edge cases and exceptions
   - Deliver the output to participant

3. **Measure value:**
   - Time saved for participant
   - Dollar value of output (ask them)
   - Quality of deliverable (1-10)
   - Would they pay? How much?

4. **Assess automation potential:**
   - Which steps can agents handle?
   - Which require human judgment?
   - What % is automatable?

5. **Record results:**
   - Use log_workflow_execution for each participant
   - Use calculate_value_delivered for final assessment

Be honest about automation potential. If this requires significant human involvement, that's important to know now.
`;
}

/**
 * Generate landing page copy based on idea
 */
export function generateLandingPageCopy(
  idea: Idea
): LandingPageConfig {
  // This would normally be done by the agent, but we can provide defaults
  const painPoints = idea.icpDetails.painPoints.slice(0, 4);

  return {
    ideaId: idea.id,
    headline: `Stop ${idea.icpDetails.painPoints[0]?.toLowerCase() || 'struggling'}`,
    subheadline: idea.problemStatement,
    painPoints: painPoints.length > 0 ? painPoints : [
      'Spending hours on repetitive tasks',
      'Missing important signals',
      'No time for strategic work'
    ],
    ctaText: 'Get Early Access',
    collectEmail: true
  };
}

/**
 * Generate prospect criteria from ICP
 */
export function generateProspectCriteria(
  icp: IcpProfile
): ProspectCriteria {
  return {
    jobTitles: [icp.title],
    companySize: icp.companySize,
    industries: icp.industry,
    technologies: icp.currentSolutions
  };
}

/**
 * Generate cold email sequence
 */
export function generateEmailSequence(
  idea: Idea
): EmailSequence {
  const icp = idea.icpDetails;
  const painPoint = icp.painPoints[0] || 'this problem';

  return {
    emails: [
      {
        subject: `Quick question about ${painPoint}`,
        body: `Hi {{firstName}},

I noticed {{company}} is in the ${icp.industry[0] || 'space'} - quick question:

How much time does your team spend on ${painPoint.toLowerCase()} each week?

I'm researching this problem and would love to learn if it's as painful for you as I'm hearing from others.

One sentence reply is perfect.

Thanks,
{{senderName}}`,
        delayDays: 0
      },
      {
        subject: `Re: Quick question about ${painPoint}`,
        body: `Hi {{firstName}},

Following up on my note about ${painPoint.toLowerCase()}.

I've been talking to ${icp.title}s who tell me they're spending 5+ hours/week on this. Is that similar to your experience?

{{senderName}}`,
        delayDays: 3
      },
      {
        subject: `${painPoint} - one more thought`,
        body: `Hi {{firstName}},

Last note - I put together a quick framework for reducing time spent on ${painPoint.toLowerCase()} that I've been sharing with ${icp.title}s.

Worth 10 minutes to walk through it?

{{senderName}}`,
        delayDays: 5
      }
    ],
    dailyLimit: 30
  };
}

/**
 * Analyze email response sentiment
 */
export type ResponseSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';

export function classifyEmailResponse(responseText: string): {
  sentiment: ResponseSentiment;
  confidence: number;
  signals: string[];
} {
  const text = responseText.toLowerCase();

  // Positive signals
  const positiveSignals: string[] = [];
  if (text.includes('yes') || text.includes('definitely')) positiveSignals.push('agreement');
  if (text.includes('how much') || text.includes('pricing')) positiveSignals.push('pricing_interest');
  if (text.includes('schedule') || text.includes('call') || text.includes('chat')) positiveSignals.push('meeting_request');
  if (text.includes('pain') || text.includes('problem') || text.includes('struggle')) positiveSignals.push('pain_acknowledgment');
  if (text.includes('hours') || text.includes('time')) positiveSignals.push('time_impact');

  // Negative signals
  const negativeSignals: string[] = [];
  if (text.includes('not interested') || text.includes('no thanks')) negativeSignals.push('rejection');
  if (text.includes('unsubscribe') || text.includes('remove')) negativeSignals.push('unsubscribe');
  if (text.includes('already have') || text.includes('using')) negativeSignals.push('existing_solution');
  if (text.includes('not relevant') || text.includes('wrong person')) negativeSignals.push('wrong_fit');

  // Neutral signals
  const neutralSignals: string[] = [];
  if (text.includes('interesting') && positiveSignals.length === 0) neutralSignals.push('polite_interest');
  if (text.includes('maybe') || text.includes('perhaps')) neutralSignals.push('uncertainty');
  if (text.includes('later') || text.includes('busy')) neutralSignals.push('timing_objection');

  // Calculate sentiment
  if (positiveSignals.length >= 2 || positiveSignals.includes('pricing_interest') || positiveSignals.includes('meeting_request')) {
    return {
      sentiment: 'POSITIVE',
      confidence: positiveSignals.length >= 3 ? 0.9 : 0.7,
      signals: positiveSignals
    };
  }

  if (negativeSignals.length > 0) {
    return {
      sentiment: 'NEGATIVE',
      confidence: negativeSignals.includes('rejection') ? 0.9 : 0.7,
      signals: negativeSignals
    };
  }

  return {
    sentiment: 'NEUTRAL',
    confidence: 0.6,
    signals: [...positiveSignals, ...neutralSignals]
  };
}
