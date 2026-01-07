# FounderOS Implementation Plan

This document outlines the concrete steps to implement the redesigned agent architecture.

## Overview

The implementation is divided into phases that build on each other. Each phase delivers working functionality that can be tested and iterated on.

---

## Phase 1: Foundation (Days 1-3)

### Goals
- Set up Claude Agent SDK integration
- Update database schema
- Implement core agent runner

### Tasks

#### 1.1 Environment Setup
```bash
# Install dependencies
npm install @anthropic-ai/sdk zod

# Add environment variables
ANTHROPIC_API_KEY=your_key_here
MEMORY_DIR=./memory
```

#### 1.2 Database Schema Updates
Add new tables to `prisma/schema.prisma`:

```prisma
// Signal clustering
model SignalCluster {
  id          String   @id @default(cuid())
  tenantId    String
  theme       String
  state       String   @default("NEW")
  createdAt   DateTime @default(now())

  signals     IdeaSignal[]
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// Pending decisions for human review
model PendingDecision {
  id          String   @id @default(cuid())
  tenantId    String
  decisionType String
  context     String   @db.Text
  options     Json
  recommendation String @db.Text
  deadline    DateTime?
  state       String   @default("PENDING")
  decision    String?
  decidedAt   DateTime?
  createdAt   DateTime @default(now())

  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// Agent session tracking
model AgentSession {
  id          String   @id @default(cuid())
  tenantId    String
  agentType   String
  state       String   @default("RUNNING")
  progressFile String
  inputTokens Int      @default(0)
  outputTokens Int     @default(0)
  startedAt   DateTime @default(now())
  completedAt DateTime?

  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// Update IdeaSignal to support clustering
model IdeaSignal {
  // ... existing fields ...
  clusterId   String?
  score       Int?

  cluster     SignalCluster? @relation(fields: [clusterId], references: [id])
}
```

Run migration:
```bash
npx prisma migrate dev --name add_agent_tables
```

#### 1.3 Create Memory Directory Structure
```bash
mkdir -p memory/sessions memory/ideas memory/signals memory/portfolio
```

### Deliverables
- [ ] Dependencies installed
- [ ] Database schema updated
- [ ] Memory directories created
- [ ] Basic agent runner working

---

## Phase 2: Signal Discovery (Days 4-7)

### Goals
- Implement Signal Scanner agent
- Build signal scoring and storage
- Create Discovery Director agent

### Tasks

#### 2.1 Implement Signal Scanning Tools
Create actual implementations for:
- `scan_reddit` - Use Reddit API or scraping
- `scan_twitter` - Use Twitter API
- `scan_linkedin_jobs` - Use LinkedIn scraper
- `scan_g2_reviews` - Scrape G2 reviews

```typescript
// src/agents/tools/signalSources.ts

export async function scanReddit(config: RedditConfig): Promise<RawSignal[]> {
  const subreddits = config.subreddits;
  const signals: RawSignal[] = [];

  for (const subreddit of subreddits) {
    const posts = await fetchRedditPosts(subreddit, config.limit);
    for (const post of posts) {
      signals.push({
        source: 'reddit',
        sourceUrl: post.permalink,
        rawContent: `${post.title}\n\n${post.selftext}`,
        createdAt: new Date(post.created_utc * 1000)
      });
    }
  }

  return signals;
}
```

#### 2.2 Implement Signal Scoring
Use the scoring logic from `signalScanner.ts`:

```typescript
// Example usage
const score = scoreSignal(rawContent);
if (score.overall >= 3) {
  await db.ideaSignal.create({
    data: {
      tenantId,
      source: 'reddit',
      sourceUrl,
      content: rawContent,
      score: score.overall
    }
  });
}
```

#### 2.3 Test Signal Scanner
```bash
# Create test script
npx ts-node scripts/test-signal-scanner.ts
```

### Deliverables
- [ ] Signal scanning tools working
- [ ] Signals stored with scores
- [ ] Discovery Director clustering signals
- [ ] Research tasks being created

---

## Phase 3: Market Research (Days 8-12)

### Goals
- Implement Market Research agent
- Build competitor analysis tools
- Create research report storage

### Tasks

#### 3.1 Implement Research Tools
```typescript
// src/agents/tools/research.ts

export async function webSearch(query: string): Promise<SearchResult[]> {
  // Use web search capability
  // ...
}

export async function searchG2Reviews(
  productName: string,
  sentiment: 'negative' | 'positive' | 'all'
): Promise<Review[]> {
  // Scrape G2 for reviews
  // ...
}

export async function analyzePricingPage(url: string): Promise<PricingInfo> {
  // Fetch and parse pricing page
  // ...
}
```

#### 3.2 Implement Research Report Parser
```typescript
// src/agents/tools/reportParser.ts

export function parseResearchReport(output: string): ResearchReport {
  // Extract structured data from agent output
  // Look for JSON blocks or parse sections
}
```

#### 3.3 Connect Research to Ideas
When research recommends PURSUE, create an Idea:

```typescript
if (report.recommendation === 'PURSUE') {
  await db.idea.create({
    data: {
      tenantId,
      problemStatement: report.problemDefinition,
      icp: report.targetIcp.title,
      arpu: report.estimatedArpu,
      agentLeverageScore: report.agentFitScore,
      state: 'SCORING'
    }
  });
}
```

### Deliverables
- [ ] Market Research agent producing reports
- [ ] Competitor analysis working
- [ ] Ideas being created from research
- [ ] File memory storing reports

---

## Phase 4: Experiment System (Days 13-20)

### Goals
- Implement Validation Controller
- Build experiment execution tools
- Create landing page generator

### Tasks

#### 4.1 Landing Page System
Option A: Use a landing page API (Carrd, Landen, etc.)
Option B: Generate static HTML and deploy to Vercel/Netlify

```typescript
// src/agents/tools/landingPage.ts

export async function createLandingPage(config: LandingPageConfig): Promise<string> {
  const html = generateLandingPageHtml(config);

  // Deploy to Vercel
  const deployment = await vercel.deployments.create({
    name: `landing-${config.ideaId}`,
    files: [{ file: 'index.html', data: html }]
  });

  return deployment.url;
}
```

#### 4.2 Cold Outreach System
Use email sending service (Resend, SendGrid, etc.):

```typescript
// src/agents/tools/outreach.ts

export async function sendColdEmailSequence(
  prospects: Prospect[],
  sequence: EmailSequence
): Promise<void> {
  for (const prospect of prospects) {
    await resend.emails.send({
      to: prospect.email,
      subject: personalizeTemplate(sequence.emails[0].subject, prospect),
      html: personalizeTemplate(sequence.emails[0].body, prospect)
    });
  }
}
```

#### 4.3 Metrics Tracking
Track experiment results:

```typescript
// src/agents/tools/metrics.ts

export async function recordLandingPageMetrics(
  experimentId: string
): Promise<void> {
  const page = await db.landingPage.findUnique({
    where: { experimentId }
  });

  // Fetch analytics (e.g., from Vercel Analytics, Plausible)
  const analytics = await fetchPageAnalytics(page.deployedUrl);

  await db.experimentResult.create({
    data: {
      experimentId,
      metric: 'visitors',
      value: analytics.visitors
    }
  });

  await db.experimentResult.create({
    data: {
      experimentId,
      metric: 'signups',
      value: analytics.conversions
    }
  });
}
```

### Deliverables
- [ ] Validation Controller making decisions
- [ ] Landing pages being created/deployed
- [ ] Cold outreach system working
- [ ] Experiment metrics being tracked
- [ ] Ideas advancing through states

---

## Phase 5: Portfolio Management (Days 21-25)

### Goals
- Implement Portfolio Strategist
- Build weekly summary system
- Create founder dashboard updates

### Tasks

#### 5.1 Portfolio Metrics Aggregation
```typescript
// src/agents/tools/portfolio.ts

export async function aggregatePortfolioMetrics(
  tenantId: string
): Promise<PortfolioState> {
  const subscriptions = await db.subscription.findMany({
    where: { tenantId, status: 'ACTIVE' }
  });

  const totalMrr = subscriptions.reduce((sum, s) => sum + s.mrr, 0);
  // ... more aggregation
}
```

#### 5.2 Decision Queue UI
Add to founder dashboard:

```tsx
// src/app/founder/decisions/page.tsx

export default async function DecisionsPage() {
  const decisions = await db.pendingDecision.findMany({
    where: { tenantId, state: 'PENDING' }
  });

  return (
    <div>
      <h1>Pending Decisions</h1>
      {decisions.map(d => (
        <DecisionCard
          key={d.id}
          decision={d}
          onApprove={() => approveDecision(d.id)}
          onReject={() => rejectDecision(d.id)}
        />
      ))}
    </div>
  );
}
```

### Deliverables
- [ ] Portfolio Strategist generating weekly memos
- [ ] Decision queue working
- [ ] Dashboard showing agent activity
- [ ] Strategy history available

---

## Phase 6: Scheduling & Automation (Days 26-30)

### Goals
- Set up cron-based scheduling
- Implement monitoring and alerting
- Build operator interface

### Tasks

#### 6.1 Cron Setup
Use Vercel Cron, QStash, or similar:

```typescript
// src/app/api/cron/agents/route.ts

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const orchestrator = getOrchestrator(db, tenantId);
  await orchestrator.runScheduledAgents();

  return new Response('OK');
}
```

Configure in `vercel.json`:
```json
{
  "crons": [
    {
      "path": "/api/cron/agents",
      "schedule": "0 * * * *"
    }
  ]
}
```

#### 6.2 Monitoring
Add logging and metrics:

```typescript
// src/lib/monitoring.ts

export async function logAgentRun(
  agentType: string,
  success: boolean,
  duration: number,
  tokenUsage: { input: number; output: number }
): Promise<void> {
  // Log to your observability platform
  console.log({
    event: 'agent_run',
    agentType,
    success,
    duration,
    tokenUsage
  });
}
```

### Deliverables
- [ ] Agents running on schedule
- [ ] Monitoring in place
- [ ] Alerts for failures
- [ ] Cost tracking

---

## Integration Points

### External Services Needed

| Service | Purpose | Priority |
|---------|---------|----------|
| Anthropic API | Claude for agents | Required |
| Vercel | Deployment + cron | Required |
| Resend/SendGrid | Cold email | High |
| Reddit API | Signal scanning | High |
| G2 Scraper | Review analysis | Medium |
| LinkedIn Scraper | Job signal scanning | Medium |
| Apollo/Hunter | Prospect data | Medium |
| Vercel Analytics | Landing page metrics | Medium |

### API Keys Required
```env
ANTHROPIC_API_KEY=
RESEND_API_KEY=
REDDIT_CLIENT_ID=
REDDIT_CLIENT_SECRET=
VERCEL_TOKEN=
# Optional
APOLLO_API_KEY=
TWITTER_BEARER_TOKEN=
```

---

## Testing Strategy

### Unit Tests
```typescript
// tests/agents/signalScorer.test.ts

describe('scoreSignal', () => {
  it('scores high for pain + frequency + budget signals', () => {
    const content = "We're spending 10 hours every week on invoice reconciliation. Hired a contractor but still painful.";
    const score = scoreSignal(content);
    expect(score.overall).toBeGreaterThanOrEqual(4);
  });

  it('scores low for vague complaints', () => {
    const content = "Paperwork is annoying";
    const score = scoreSignal(content);
    expect(score.overall).toBeLessThanOrEqual(2);
  });
});
```

### Integration Tests
```typescript
// tests/integration/signalPipeline.test.ts

describe('Signal Pipeline', () => {
  it('flows from scan to cluster to research task', async () => {
    // 1. Scan signals
    const signals = await scanReddit({ subreddits: ['test'], limit: 10 });

    // 2. Store high-scoring signals
    const stored = await storeSignals(signals.filter(s => s.score >= 3));

    // 3. Run Discovery Director
    const result = await orchestrator.runDiscoveryDirector();

    // 4. Verify clusters created
    const clusters = await db.signalCluster.findMany();
    expect(clusters.length).toBeGreaterThan(0);
  });
});
```

---

## Success Metrics

Track these to know if the system is working:

| Metric | Target | How to Measure |
|--------|--------|----------------|
| Signal Quality | >50% forwarded lead to research | signals_researched / signals_forwarded |
| Research Hit Rate | >20% become PURSUE ideas | pursue_recommendations / research_tasks |
| Experiment Velocity | 3-5/week | experiments_launched per week |
| Validation Accuracy | <10% false positives | ideas_killed_after_validate / ideas_validated |
| Cost Efficiency | <$500/month | total_api_costs |
| Time to Validation | <4 weeks | avg(validated_at - created_at) |

---

## Risk Mitigation

### API Costs
- Start with `claude-sonnet-4-20250514` instead of Opus
- Implement token budgets per agent
- Cache common queries

### Quality Control
- Require human approval for major decisions
- Implement confidence thresholds
- Log all agent reasoning for review

### Rate Limits
- Implement exponential backoff
- Queue agent runs
- Distribute load across day

---

## Next Steps After Implementation

1. **Tune Signal Sources**: Adjust subreddits, keywords based on quality
2. **Refine Scoring**: Update weights based on what converts
3. **Expand Experiments**: Add more experiment types (ads, content, etc.)
4. **Build Learning Loop**: Track which signals led to validated ideas
5. **Add More ICPs**: Expand beyond initial target markets
