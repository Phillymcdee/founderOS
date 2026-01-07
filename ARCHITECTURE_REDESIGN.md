# FounderOS Architecture Redesign with Claude Agent SDK

> **Mission**: Build a portfolio of agent-native services that run nearly autonomously, generating $1M+ annual profit from market-validated business ideas.

## Executive Summary

The current founderOS architecture has solid foundations (5-layer model, event sourcing, intent separation) but treats "agents" as simple TypeScript functions rather than autonomous reasoning systems. This redesign rebuilds the core around Claude Agent SDK to create a **truly autonomous idea validation and portfolio management system**.

### Key Changes

| Current | Redesigned |
|---------|------------|
| L1 "agents" are TypeScript functions | Actual Claude agents with reasoning and tool use |
| Keyword-based scoring | LLM-powered market analysis |
| Simulated demand tests | Real automated outreach, landing pages, ad tests |
| Manual triggers for everything | Autonomous scheduling and execution |
| Predefined archetypes | Discovered patterns from real validation |
| Single-threaded workflows | Parallel agent execution |

---

## Part 1: The Real Problem

### What You're Actually Building

You're not building a "founder OS" - you're building an **Autonomous Business Discovery Machine** that:

1. **Continuously monitors markets** for underserved pain points
2. **Generates and validates hypotheses** about agent-native product opportunities
3. **Runs real experiments** with real customers
4. **Makes decisions** about what to build, kill, or double-down on
5. **Manages a portfolio** of validated products with minimal human intervention

### Why the Current Architecture Falls Short

1. **No Real Validation**: Current "experiments" are just text descriptions analyzed by keywords
2. **No Autonomous Action**: Every flow needs manual triggering via API calls
3. **No Learning Loop**: System doesn't improve based on outcomes
4. **Fake Signals**: Scraping job posts ≠ understanding market demand
5. **Static Framework**: Archetypes are predefined, not discovered

---

## Part 2: Redesigned Architecture

### Core Principles

1. **Agents are Reasoners, Not Functions**: Each agent is a Claude instance with tools, memory, and autonomy
2. **Real Validation > Scoring**: Actual customer signals (emails, sign-ups, replies) beat keyword matching
3. **Parallel by Default**: Multiple hypotheses tested simultaneously
4. **External Memory**: File-based state for long-running agents
5. **Human-in-the-Loop for Decisions, Not Execution**: Founders approve strategy, agents execute

### New Layer Model

```
┌─────────────────────────────────────────────────────────────────────┐
│  L5 - ORCHESTRATOR AGENTS (Meta-level Coordination)                 │
│  ├─ Portfolio Strategist Agent (resource allocation)                │
│  ├─ Discovery Director Agent (what signals to pursue)               │
│  └─ Validation Controller Agent (experiment prioritization)         │
├─────────────────────────────────────────────────────────────────────┤
│  L4 - INTERFACES (Unchanged - dashboards, APIs)                     │
├─────────────────────────────────────────────────────────────────────┤
│  L3 - INTENT (Founder Goals & Constraints)                          │
│  ├─ Portfolio Intent (profit targets, time budget, risk appetite)   │
│  ├─ Discovery Intent (markets to explore, domains to avoid)         │
│  └─ Validation Intent (experiment budgets, success thresholds)      │
├─────────────────────────────────────────────────────────────────────┤
│  L2 - WORKFLOW AGENTS (Multi-step Autonomous Workflows)             │
│  ├─ Market Research Agent (deep-dive analysis)                      │
│  ├─ Demand Test Agent (runs real experiments)                       │
│  ├─ Competitor Intel Agent (analyzes alternatives)                  │
│  └─ Product Architect Agent (designs MVPs)                          │
├─────────────────────────────────────────────────────────────────────┤
│  L1 - SPECIALIST AGENTS (Single-purpose Workers)                    │
│  ├─ Signal Scanner Agent (monitors sources)                         │
│  ├─ Pain Extractor Agent (identifies problems)                      │
│  ├─ ICP Profiler Agent (defines target customers)                   │
│  ├─ Landing Page Agent (creates/deploys test pages)                 │
│  ├─ Outreach Agent (sends cold emails)                              │
│  ├─ Response Analyzer Agent (interprets replies)                    │
│  └─ Metrics Agent (tracks experiment results)                       │
├─────────────────────────────────────────────────────────────────────┤
│  L0 - MEMORY LAYER (Database + File Memory + Events)                │
│  ├─ Postgres (structured state, events)                             │
│  ├─ File Memory (agent progress, experiment logs)                   │
│  └─ Vector Store (signal embeddings, similar problems)              │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Part 3: Agent Definitions

### L5 - Orchestrator Agents

These are meta-agents that coordinate other agents. They run weekly/daily and make high-level decisions.

#### 3.1 Portfolio Strategist Agent

```typescript
// agents/l5/portfolioStrategist.ts

export const PortfolioStrategistConfig = {
  name: "Portfolio Strategist",
  description: "Allocates founder attention and resources across portfolio",
  schedule: "weekly", // Every Monday

  systemPrompt: `You are a strategic portfolio manager for a solo founder building agent-native products.

Your job is to:
1. Review the current portfolio state (products, experiments, pipeline)
2. Assess resource allocation (founder time, experiment budget)
3. Recommend what to focus on next week
4. Flag products/experiments to kill or double-down on

You have access to:
- Portfolio metrics (MRR, churn, runway per product)
- Experiment pipeline (what's being validated)
- Founder intent (profit goals, time constraints)

Output a weekly strategy memo with specific actions.`,

  tools: [
    "read_portfolio_state",
    "read_experiment_pipeline",
    "read_founder_intent",
    "write_weekly_strategy",
    "flag_for_human_review"
  ],

  approvalRequired: true, // Founder approves strategy before execution
};
```

#### 3.2 Discovery Director Agent

```typescript
// agents/l5/discoveryDirector.ts

export const DiscoveryDirectorConfig = {
  name: "Discovery Director",
  description: "Decides which market signals to pursue and where to look",
  schedule: "daily",

  systemPrompt: `You are a market opportunity scout for agent-native B2B products.

Your job is to:
1. Review incoming signals from all sources
2. Cluster them into potential opportunity themes
3. Prioritize which themes deserve deeper research
4. Assign research tasks to the Market Research Agent

Focus on finding problems that:
- Are painful and recurring (weekly/daily frequency)
- Have clean data surfaces (APIs, email, CRM)
- Can be mostly automated (70%+ agent ownership)
- Target B2B customers willing to pay $150+/month

You do NOT validate ideas. You identify promising signals and hand them off.`,

  tools: [
    "read_signal_queue",
    "cluster_signals",
    "read_discovery_intent",
    "assign_research_task",
    "archive_low_quality_signals"
  ],

  approvalRequired: false, // Autonomous within intent bounds
};
```

#### 3.3 Validation Controller Agent

```typescript
// agents/l5/validationController.ts

export const ValidationControllerConfig = {
  name: "Validation Controller",
  description: "Prioritizes and manages validation experiments",
  schedule: "daily",

  systemPrompt: `You are an experiment portfolio manager for business idea validation.

Your job is to:
1. Review ideas that passed research phase
2. Design validation experiments (landing pages, cold outreach, ads)
3. Prioritize experiments by expected information value
4. Monitor running experiments
5. Make kill/continue/validate decisions based on results

Experiment types (in order of cost):
1. SIGNAL TEST: Landing page with value prop, measure sign-ups
2. OUTREACH TEST: Cold email to 50-100 ICPs, measure positive replies
3. WORKFLOW TEST: Manual service for 5-10 customers, measure value delivered
4. AGENT TEST: Automate workflow, measure quality and coverage

Kill criteria:
- Signal test: <5% sign-up rate after 500 visitors
- Outreach test: <10% positive reply rate after 100 sends
- Workflow test: <$200 value delivered per customer

Validate criteria:
- All 3 test types passed
- Clear path to $150+ ARPU
- 70%+ workflow can be automated`,

  tools: [
    "read_research_queue",
    "design_experiment",
    "launch_experiment",
    "read_experiment_results",
    "update_idea_state",
    "request_human_decision"
  ],

  approvalRequired: false, // Autonomous for experiments under budget
};
```

---

### L2 - Workflow Agents

These agents handle complex multi-step research and validation tasks.

#### 3.4 Market Research Agent

```typescript
// agents/l2/marketResearcher.ts

export const MarketResearcherConfig = {
  name: "Market Researcher",
  description: "Conducts deep-dive research on opportunity themes",

  systemPrompt: `You are a senior market researcher specializing in B2B SaaS opportunities.

When assigned a research task, you:
1. Search for existing solutions and competitors
2. Find real customer complaints and pain points
3. Estimate market size and willingness to pay
4. Identify ideal customer profile (ICP)
5. Assess agent-native fit (what % can be automated)

Research sources:
- Web search for competitor products
- G2/Capterra reviews for pain points
- Reddit/Twitter for customer complaints
- Job postings for budget signals
- LinkedIn for ICP validation

Output a structured research report with:
- Problem definition
- Existing solutions and gaps
- Target ICP with specifics
- Estimated ARPU potential
- Agent-fit assessment (1-3)
- Recommendation: PURSUE / PARK / KILL`,

  tools: [
    "web_search",
    "web_fetch",
    "search_g2_reviews",
    "search_reddit",
    "search_linkedin_jobs",
    "write_research_report"
  ],

  maxConcurrent: 3, // Can run 3 research tasks in parallel
};
```

#### 3.5 Demand Test Agent

```typescript
// agents/l2/demandTester.ts

export const DemandTesterConfig = {
  name: "Demand Tester",
  description: "Executes real demand validation experiments",

  systemPrompt: `You are an expert at validating business ideas with minimal resources.

When assigned a validation experiment, you:

FOR LANDING PAGE TESTS:
1. Write compelling copy based on the pain point
2. Create a simple landing page (using provided template)
3. Set up tracking for sign-ups
4. Report results after sufficient traffic

FOR COLD OUTREACH TESTS:
1. Build target list from ICP criteria
2. Write personalized cold email sequence
3. Send via approved email infrastructure
4. Track opens, replies, and sentiment
5. Report positive reply rate

FOR WORKFLOW TESTS:
1. Define the manual workflow steps
2. Recruit test customers (from positive replies)
3. Execute the workflow manually
4. Measure time saved / value delivered
5. Document what can be automated

You must accurately report results. Do not over-interpret polite responses.
"Interesting" or "sounds cool" = NOT a positive signal.
"Yes, I have this problem weekly and would pay to solve it" = positive signal.`,

  tools: [
    "create_landing_page",
    "deploy_landing_page",
    "read_landing_page_metrics",
    "build_prospect_list",
    "send_cold_email_sequence",
    "read_email_metrics",
    "schedule_customer_call",
    "log_workflow_execution",
    "calculate_value_delivered"
  ],

  budgetPerExperiment: {
    landingPage: "$50", // Hosting, maybe some ads
    coldOutreach: "$100", // Email tools, prospect data
    workflowTest: "$500" // Time cost
  }
};
```

#### 3.6 Competitor Intel Agent

```typescript
// agents/l2/competitorIntel.ts

export const CompetitorIntelConfig = {
  name: "Competitor Intelligence",
  description: "Analyzes competitive landscape for validated ideas",

  systemPrompt: `You are a competitive intelligence analyst.

When analyzing a product opportunity, you:
1. Identify all existing solutions (direct and indirect)
2. Analyze their pricing, positioning, and features
3. Read customer reviews to find gaps
4. Assess barriers to entry
5. Identify differentiation opportunities

Output a competitive analysis with:
- Competitor matrix (features, pricing, ICP)
- Gap analysis (what's missing)
- Barrier assessment (moats, switching costs)
- Positioning recommendation
- Risk assessment`,

  tools: [
    "web_search",
    "web_fetch",
    "analyze_pricing_page",
    "read_g2_reviews",
    "read_capterra_reviews",
    "write_competitive_analysis"
  ]
};
```

---

### L1 - Specialist Agents

Single-purpose agents that handle specific tasks.

#### 3.7 Signal Scanner Agent

```typescript
// agents/l1/signalScanner.ts

export const SignalScannerConfig = {
  name: "Signal Scanner",
  description: "Monitors sources for market signals",
  schedule: "continuous", // Runs every 6 hours

  systemPrompt: `You scan configured sources for signals of B2B pain points.

A good signal indicates:
- Real person complaining about a recurring problem
- Problem involves digital workflows (not physical)
- Implies budget (jobs, tools, consultants mentioned)
- Frequent enough to warrant automation

Score each signal 1-5:
5 = Explicit pain + budget signal + recurring
4 = Clear pain + some budget signal
3 = Pain mentioned but unclear frequency/budget
2 = Vague dissatisfaction
1 = Just informational, no pain

Only forward signals scoring 3+.`,

  sources: [
    { type: "reddit", subreddits: ["startups", "SaaS", "smallbusiness", "Entrepreneur"] },
    { type: "twitter", keywords: ["hate when", "wish there was", "anyone know a tool"] },
    { type: "linkedin_jobs", filters: ["ops", "automation", "operations manager"] },
    { type: "g2_reviews", categories: ["project-management", "crm", "support"] },
    { type: "hacker_news", sections: ["ask", "show"] }
  ],

  tools: [
    "scan_reddit",
    "scan_twitter",
    "scan_linkedin_jobs",
    "scan_g2_reviews",
    "scan_hacker_news",
    "score_signal",
    "store_signal"
  ]
};
```

#### 3.8 Response Analyzer Agent

```typescript
// agents/l1/responseAnalyzer.ts

export const ResponseAnalyzerConfig = {
  name: "Response Analyzer",
  description: "Interprets experiment responses for genuine interest",

  systemPrompt: `You analyze responses to cold outreach and landing page sign-ups.

Your job is to distinguish genuine interest from politeness.

POSITIVE signals (count toward validation):
- "Yes, I deal with this every week"
- "How much does it cost?"
- "Can I try it?"
- "This is exactly what I need"
- Scheduling a call
- Providing detailed use case

NEUTRAL signals (don't count):
- "Interesting"
- "Sounds cool"
- "I'll check it out"
- "Maybe later"
- No response

NEGATIVE signals (count against):
- "Not relevant to me"
- "We already have a solution"
- "Too expensive"
- Unsubscribe

Be conservative. We want real demand, not false positives.`,

  tools: [
    "read_email_thread",
    "classify_response",
    "update_experiment_metrics"
  ]
};
```

---

## Part 4: Tool Definitions

### Core Tools for Claude Agent SDK

```typescript
// tools/index.ts

import { tool } from '@anthropic-ai/claude-agent-sdk';

// ============ MEMORY TOOLS ============

export const readPortfolioState = tool({
  name: "read_portfolio_state",
  description: "Read current portfolio metrics and product states",
  input_schema: {
    type: "object",
    properties: {},
    required: []
  },
  handler: async () => {
    const products = await db.product.findMany({
      include: { subscriptions: true, metrics: true }
    });
    return formatPortfolioState(products);
  }
});

export const readExperimentPipeline = tool({
  name: "read_experiment_pipeline",
  description: "Read all active and recent experiments",
  input_schema: {
    type: "object",
    properties: {
      status: { type: "string", enum: ["active", "completed", "all"] }
    }
  },
  handler: async ({ status }) => {
    const experiments = await db.experiment.findMany({
      where: status === "all" ? {} : { status },
      include: { idea: true, results: true }
    });
    return formatExperiments(experiments);
  }
});

export const writeProgress = tool({
  name: "write_progress",
  description: "Write progress to file memory for long-running tasks",
  input_schema: {
    type: "object",
    properties: {
      task_id: { type: "string" },
      progress: { type: "string" },
      next_steps: { type: "array", items: { type: "string" } }
    },
    required: ["task_id", "progress"]
  },
  handler: async ({ task_id, progress, next_steps }) => {
    const path = `./memory/progress/${task_id}.json`;
    await fs.writeFile(path, JSON.stringify({ progress, next_steps, updated: new Date() }));
    return { success: true };
  }
});

// ============ RESEARCH TOOLS ============

export const webSearch = tool({
  name: "web_search",
  description: "Search the web for information",
  input_schema: {
    type: "object",
    properties: {
      query: { type: "string" },
      num_results: { type: "number", default: 10 }
    },
    required: ["query"]
  },
  handler: async ({ query, num_results }) => {
    // Uses built-in web search capability
    return await performWebSearch(query, num_results);
  }
});

export const searchG2Reviews = tool({
  name: "search_g2_reviews",
  description: "Search G2 reviews for product feedback and pain points",
  input_schema: {
    type: "object",
    properties: {
      product_name: { type: "string" },
      category: { type: "string" },
      sentiment: { type: "string", enum: ["negative", "positive", "all"] }
    }
  },
  handler: async ({ product_name, category, sentiment }) => {
    // Scrape G2 or use their API
    return await scrapeG2Reviews(product_name, category, sentiment);
  }
});

// ============ EXPERIMENT TOOLS ============

export const createLandingPage = tool({
  name: "create_landing_page",
  description: "Create a landing page for demand testing",
  input_schema: {
    type: "object",
    properties: {
      idea_id: { type: "string" },
      headline: { type: "string" },
      subheadline: { type: "string" },
      pain_points: { type: "array", items: { type: "string" } },
      cta_text: { type: "string" },
      collect_email: { type: "boolean", default: true }
    },
    required: ["idea_id", "headline", "subheadline", "pain_points"]
  },
  handler: async (params) => {
    const page = await generateLandingPage(params);
    await db.landingPage.create({ data: { ...page, ideaId: params.idea_id } });
    return { page_id: page.id, preview_url: page.previewUrl };
  }
});

export const deployLandingPage = tool({
  name: "deploy_landing_page",
  description: "Deploy a landing page and start tracking",
  input_schema: {
    type: "object",
    properties: {
      page_id: { type: "string" },
      domain: { type: "string", description: "Subdomain to use" }
    },
    required: ["page_id"]
  },
  handler: async ({ page_id, domain }) => {
    const deployment = await deployToVercel(page_id, domain);
    return { live_url: deployment.url, tracking_enabled: true };
  }
});

export const buildProspectList = tool({
  name: "build_prospect_list",
  description: "Build a list of prospects matching ICP criteria",
  input_schema: {
    type: "object",
    properties: {
      idea_id: { type: "string" },
      icp_criteria: {
        type: "object",
        properties: {
          job_titles: { type: "array", items: { type: "string" } },
          company_size: { type: "string" },
          industries: { type: "array", items: { type: "string" } },
          technologies: { type: "array", items: { type: "string" } }
        }
      },
      count: { type: "number", default: 100 }
    },
    required: ["idea_id", "icp_criteria"]
  },
  handler: async ({ idea_id, icp_criteria, count }) => {
    // Use Apollo, LinkedIn Sales Nav, or similar
    const prospects = await findProspects(icp_criteria, count);
    await db.prospectList.create({
      data: { ideaId: idea_id, prospects, criteria: icp_criteria }
    });
    return { prospect_count: prospects.length, sample: prospects.slice(0, 5) };
  }
});

export const sendColdEmailSequence = tool({
  name: "send_cold_email_sequence",
  description: "Send a cold email sequence to prospects",
  input_schema: {
    type: "object",
    properties: {
      idea_id: { type: "string" },
      prospect_list_id: { type: "string" },
      sequence: {
        type: "array",
        items: {
          type: "object",
          properties: {
            subject: { type: "string" },
            body: { type: "string" },
            delay_days: { type: "number" }
          }
        }
      },
      daily_limit: { type: "number", default: 30 }
    },
    required: ["idea_id", "prospect_list_id", "sequence"]
  },
  handler: async ({ idea_id, prospect_list_id, sequence, daily_limit }) => {
    const campaign = await createEmailCampaign(idea_id, prospect_list_id, sequence, daily_limit);
    return { campaign_id: campaign.id, status: "scheduled", first_send: campaign.firstSendDate };
  }
});

// ============ DECISION TOOLS ============

export const updateIdeaState = tool({
  name: "update_idea_state",
  description: "Update the state of an idea based on experiment results",
  input_schema: {
    type: "object",
    properties: {
      idea_id: { type: "string" },
      new_state: {
        type: "string",
        enum: ["RESEARCHING", "TESTING", "VALIDATED", "KILLED", "PARKED"]
      },
      reason: { type: "string" },
      evidence: { type: "array", items: { type: "string" } }
    },
    required: ["idea_id", "new_state", "reason"]
  },
  handler: async ({ idea_id, new_state, reason, evidence }) => {
    await db.idea.update({
      where: { id: idea_id },
      data: { state: new_state }
    });
    await logEvent("IDEA_STATE_CHANGED", { idea_id, new_state, reason, evidence });
    return { success: true };
  }
});

export const requestHumanDecision = tool({
  name: "request_human_decision",
  description: "Escalate a decision to the founder for approval",
  input_schema: {
    type: "object",
    properties: {
      decision_type: { type: "string" },
      context: { type: "string" },
      options: { type: "array", items: { type: "string" } },
      recommendation: { type: "string" },
      deadline: { type: "string" }
    },
    required: ["decision_type", "context", "options", "recommendation"]
  },
  handler: async (params) => {
    const decision = await db.pendingDecision.create({ data: params });
    await sendNotification("decision_needed", decision);
    return { decision_id: decision.id, status: "awaiting_human" };
  }
});
```

---

## Part 5: Data Model (Updated Schema)

```prisma
// prisma/schema.prisma (additions)

// ============ SIGNAL DISCOVERY ============

model Signal {
  id          String   @id @default(cuid())
  tenantId    String
  source      String   // reddit, twitter, linkedin, g2, etc.
  sourceUrl   String?
  rawContent  String
  extractedPain String?
  score       Int      // 1-5 signal quality
  clusterId   String?  // grouped signals
  processedAt DateTime?
  createdAt   DateTime @default(now())

  cluster     SignalCluster? @relation(fields: [clusterId], references: [id])
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

model SignalCluster {
  id          String   @id @default(cuid())
  tenantId    String
  theme       String   // "expense-tracking-pain", "crm-data-quality"
  signals     Signal[]
  researchTaskId String?
  state       String   @default("NEW") // NEW, RESEARCHING, RESEARCHED, ARCHIVED
  createdAt   DateTime @default(now())

  researchTask ResearchTask? @relation(fields: [researchTaskId], references: [id])
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// ============ RESEARCH PIPELINE ============

model ResearchTask {
  id          String   @id @default(cuid())
  tenantId    String
  clusterId   String
  assignedAgent String
  state       String   @default("PENDING") // PENDING, IN_PROGRESS, COMPLETED
  priority    Int      @default(0)

  // Research outputs
  report      Json?
  recommendation String? // PURSUE, PARK, KILL

  startedAt   DateTime?
  completedAt DateTime?
  createdAt   DateTime @default(now())

  cluster     SignalCluster[]
  idea        Idea?
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// ============ IDEAS (Rethought) ============

model Idea {
  id          String   @id @default(cuid())
  tenantId    String

  // Core definition
  problemStatement String
  targetIcp   String
  icpDetails  Json     // structured ICP data

  // Research data
  researchTaskId String? @unique
  competitorAnalysis Json?
  marketSize  String?
  estimatedArpu Int?
  agentFitScore Int?   // 1-3

  // Validation state
  state       String   @default("RESEARCHING")
  // RESEARCHING -> TESTING -> VALIDATED / KILLED / PARKED

  // Experiment tracking
  experiments Experiment[]

  // If validated, link to product
  productId   String?

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  researchTask ResearchTask? @relation(fields: [researchTaskId], references: [id])
  product     Product? @relation(fields: [productId], references: [id])
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// ============ EXPERIMENTS (Real Validation) ============

model Experiment {
  id          String   @id @default(cuid())
  tenantId    String
  ideaId      String

  type        String   // LANDING_PAGE, COLD_OUTREACH, WORKFLOW, AGENT
  state       String   @default("DESIGNED")
  // DESIGNED -> RUNNING -> COMPLETED -> ANALYZED

  // Design
  hypothesis  String
  successCriteria Json
  budget      Int?

  // Execution
  startedAt   DateTime?
  completedAt DateTime?

  // Results
  results     ExperimentResult[]
  verdict     String?  // PASSED, FAILED, INCONCLUSIVE
  confidence  String?  // HIGH, MEDIUM, LOW
  analysis    String?

  createdAt   DateTime @default(now())

  idea        Idea     @relation(fields: [ideaId], references: [id])
  landingPage LandingPage?
  emailCampaign EmailCampaign?
  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

model ExperimentResult {
  id          String   @id @default(cuid())
  experimentId String

  metric      String   // "signup_rate", "positive_reply_rate", "value_delivered"
  value       Float
  context     Json?
  recordedAt  DateTime @default(now())

  experiment  Experiment @relation(fields: [experimentId], references: [id])
}

// ============ LANDING PAGES ============

model LandingPage {
  id          String   @id @default(cuid())
  experimentId String  @unique

  headline    String
  subheadline String
  painPoints  String[]
  ctaText     String

  deployedUrl String?
  state       String   @default("DRAFT") // DRAFT, DEPLOYED, ARCHIVED

  // Metrics
  visitors    Int      @default(0)
  signups     Int      @default(0)

  createdAt   DateTime @default(now())

  experiment  Experiment @relation(fields: [experimentId], references: [id])
}

// ============ EMAIL CAMPAIGNS ============

model EmailCampaign {
  id          String   @id @default(cuid())
  experimentId String  @unique

  prospectListId String
  sequence    Json     // array of email templates
  dailyLimit  Int

  state       String   @default("SCHEDULED") // SCHEDULED, RUNNING, PAUSED, COMPLETED

  // Metrics
  sent        Int      @default(0)
  opened      Int      @default(0)
  replied     Int      @default(0)
  positiveReplies Int  @default(0)

  startedAt   DateTime?
  completedAt DateTime?

  experiment  Experiment @relation(fields: [experimentId], references: [id])
  prospectList ProspectList @relation(fields: [prospectListId], references: [id])
}

model ProspectList {
  id          String   @id @default(cuid())
  ideaId      String

  criteria    Json
  prospects   Json     // array of prospect objects
  count       Int

  createdAt   DateTime @default(now())

  campaigns   EmailCampaign[]
}

// ============ AGENT MEMORY ============

model AgentSession {
  id          String   @id @default(cuid())
  tenantId    String
  agentType   String   // "portfolio_strategist", "market_researcher", etc.

  state       String   @default("RUNNING") // RUNNING, COMPLETED, FAILED

  // Progress tracking
  progressFile String  // path to progress.json

  // Token usage
  inputTokens Int      @default(0)
  outputTokens Int     @default(0)

  startedAt   DateTime @default(now())
  completedAt DateTime?

  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}

// ============ PENDING DECISIONS ============

model PendingDecision {
  id          String   @id @default(cuid())
  tenantId    String

  decisionType String
  context     String
  options     String[]
  recommendation String
  deadline    DateTime?

  state       String   @default("PENDING") // PENDING, APPROVED, REJECTED
  decision    String?
  decidedAt   DateTime?

  createdAt   DateTime @default(now())

  tenant      Tenant   @relation(fields: [tenantId], references: [id])
}
```

---

## Part 6: Agent Orchestration System

### Main Entry Point

```typescript
// agents/orchestrator.ts

import { ClaudeSDKClient } from '@anthropic-ai/claude-agent-sdk';
import {
  PortfolioStrategistConfig,
  DiscoveryDirectorConfig,
  ValidationControllerConfig,
  MarketResearcherConfig,
  DemandTesterConfig,
  SignalScannerConfig,
  ResponseAnalyzerConfig
} from './configs';
import * as tools from './tools';

export class FounderOSOrchestrator {
  private client: ClaudeSDKClient;
  private db: PrismaClient;

  constructor(apiKey: string, db: PrismaClient) {
    this.client = new ClaudeSDKClient({ apiKey });
    this.db = db;
  }

  // ============ L5 AGENTS (SCHEDULED) ============

  async runPortfolioStrategist(tenantId: string) {
    const session = await this.client.connect();

    // Load context
    const portfolioState = await this.loadPortfolioState(tenantId);
    const experimentPipeline = await this.loadExperimentPipeline(tenantId);
    const founderIntent = await this.loadFounderIntent(tenantId);

    const prompt = `
${PortfolioStrategistConfig.systemPrompt}

## Current Portfolio State
${JSON.stringify(portfolioState, null, 2)}

## Experiment Pipeline
${JSON.stringify(experimentPipeline, null, 2)}

## Founder Intent
${JSON.stringify(founderIntent, null, 2)}

Generate a weekly strategy memo with specific recommendations.
`;

    const result = await session.query(prompt, {
      allowedTools: PortfolioStrategistConfig.tools.map(t => tools[t])
    });

    // Strategy requires human approval
    await this.createPendingDecision(tenantId, {
      decisionType: "weekly_strategy",
      context: result.content,
      options: ["approve", "modify", "reject"],
      recommendation: "Review and approve the weekly strategy"
    });

    return result;
  }

  async runDiscoveryDirector(tenantId: string) {
    const session = await this.client.connect();

    // Load recent signals
    const signals = await this.db.signal.findMany({
      where: { tenantId, processedAt: null, score: { gte: 3 } },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    const intent = await this.loadDiscoveryIntent(tenantId);

    const prompt = `
${DiscoveryDirectorConfig.systemPrompt}

## Unprocessed Signals (${signals.length})
${JSON.stringify(signals, null, 2)}

## Discovery Intent
${JSON.stringify(intent, null, 2)}

Cluster these signals, identify the top 3 themes worth researching, and assign research tasks.
`;

    const result = await session.query(prompt, {
      allowedTools: DiscoveryDirectorConfig.tools.map(t => tools[t])
    });

    return result;
  }

  async runValidationController(tenantId: string) {
    const session = await this.client.connect();

    // Load ideas ready for validation
    const ideas = await this.db.idea.findMany({
      where: {
        tenantId,
        state: { in: ['RESEARCHING', 'TESTING'] }
      },
      include: { experiments: true }
    });

    // Load running experiments
    const runningExperiments = await this.db.experiment.findMany({
      where: { tenantId, state: 'RUNNING' },
      include: { results: true, idea: true }
    });

    const intent = await this.loadValidationIntent(tenantId);

    const prompt = `
${ValidationControllerConfig.systemPrompt}

## Ideas in Pipeline (${ideas.length})
${JSON.stringify(ideas, null, 2)}

## Running Experiments (${runningExperiments.length})
${JSON.stringify(runningExperiments, null, 2)}

## Validation Intent
${JSON.stringify(intent, null, 2)}

Review running experiments, make decisions, and design new experiments for ideas ready to test.
`;

    const result = await session.query(prompt, {
      allowedTools: ValidationControllerConfig.tools.map(t => tools[t])
    });

    return result;
  }

  // ============ L2 AGENTS (ON DEMAND) ============

  async runMarketResearch(tenantId: string, clusterId: string) {
    const session = await this.client.connect();

    const cluster = await this.db.signalCluster.findUnique({
      where: { id: clusterId },
      include: { signals: true }
    });

    const prompt = `
${MarketResearcherConfig.systemPrompt}

## Research Assignment
Theme: ${cluster.theme}

## Source Signals (${cluster.signals.length})
${cluster.signals.map(s => `- ${s.rawContent} (score: ${s.score})`).join('\n')}

Conduct deep-dive research and produce a structured report.
`;

    const result = await session.query(prompt, {
      allowedTools: MarketResearcherConfig.tools.map(t => tools[t])
    });

    return result;
  }

  async runDemandTest(tenantId: string, experimentId: string) {
    const session = await this.client.connect();

    const experiment = await this.db.experiment.findUnique({
      where: { id: experimentId },
      include: { idea: true }
    });

    const prompt = `
${DemandTesterConfig.systemPrompt}

## Experiment Details
Type: ${experiment.type}
Hypothesis: ${experiment.hypothesis}
Success Criteria: ${JSON.stringify(experiment.successCriteria)}
Budget: $${experiment.budget}

## Idea Context
Problem: ${experiment.idea.problemStatement}
ICP: ${experiment.idea.targetIcp}
ICP Details: ${JSON.stringify(experiment.idea.icpDetails)}

Execute this ${experiment.type} experiment.
`;

    const result = await session.query(prompt, {
      allowedTools: DemandTesterConfig.tools.map(t => tools[t])
    });

    return result;
  }

  // ============ L1 AGENTS (CONTINUOUS) ============

  async runSignalScanner(tenantId: string) {
    const session = await this.client.connect();

    const intent = await this.loadDiscoveryIntent(tenantId);

    const prompt = `
${SignalScannerConfig.systemPrompt}

## Configured Sources
${JSON.stringify(SignalScannerConfig.sources, null, 2)}

## Discovery Intent
${JSON.stringify(intent, null, 2)}

Scan all sources and store signals scoring 3+.
`;

    const result = await session.query(prompt, {
      allowedTools: SignalScannerConfig.tools.map(t => tools[t])
    });

    return result;
  }

  // ============ SCHEDULING ============

  async runScheduledAgents() {
    const tenants = await this.db.tenant.findMany();

    for (const tenant of tenants) {
      const intent = await this.loadFounderIntent(tenant.id);

      // Signal Scanner - every 6 hours
      await this.scheduleJob('signal_scanner', tenant.id, '0 */6 * * *', async () => {
        await this.runSignalScanner(tenant.id);
      });

      // Discovery Director - daily
      await this.scheduleJob('discovery_director', tenant.id, '0 9 * * *', async () => {
        await this.runDiscoveryDirector(tenant.id);
      });

      // Validation Controller - daily
      await this.scheduleJob('validation_controller', tenant.id, '0 10 * * *', async () => {
        await this.runValidationController(tenant.id);
      });

      // Portfolio Strategist - weekly
      await this.scheduleJob('portfolio_strategist', tenant.id, '0 9 * * 1', async () => {
        await this.runPortfolioStrategist(tenant.id);
      });
    }
  }
}
```

---

## Part 7: Intent Configuration (Updated)

```typescript
// src/l3/founderIntent.ts

import { z } from 'zod';

export const FounderIntentSchema = z.object({
  // Portfolio goals
  portfolio: z.object({
    targetAnnualProfit: z.number().default(1000000),
    maxProducts: z.number().default(4),
    maxWeeklyHours: z.number().default(15),
    riskAppetite: z.enum(['conservative', 'balanced', 'aggressive']).default('balanced')
  }),

  // Discovery constraints
  discovery: z.object({
    targetMarkets: z.array(z.string()).default(['b2b-saas', 'agencies', 'creators']),
    excludedDomains: z.array(z.string()).default(['medical', 'securities', 'gambling', 'weapons']),
    minArpu: z.number().default(150),
    minAgentFit: z.number().default(2), // 1-3 scale
    signalSources: z.array(z.string()).default(['reddit', 'twitter', 'g2', 'linkedin'])
  }),

  // Validation rules
  validation: z.object({
    experimentBudget: z.object({
      perExperiment: z.number().default(200),
      monthlyTotal: z.number().default(2000)
    }),
    successThresholds: z.object({
      landingPageSignupRate: z.number().default(0.05), // 5%
      coldOutreachPositiveRate: z.number().default(0.10), // 10%
      workflowValuePerCustomer: z.number().default(200) // $200
    }),
    autoKillRules: z.array(z.object({
      metric: z.string(),
      threshold: z.number(),
      minSampleSize: z.number()
    })).default([
      { metric: 'signup_rate', threshold: 0.02, minSampleSize: 500 },
      { metric: 'positive_reply_rate', threshold: 0.05, minSampleSize: 100 }
    ])
  }),

  // Autonomy boundaries
  autonomy: z.object({
    // What agents can do without approval
    autoApprove: z.array(z.string()).default([
      'scan_signals',
      'cluster_signals',
      'research_opportunity',
      'design_experiment',
      'launch_landing_page',
      'send_cold_email_under_100'
    ]),
    // What requires human approval
    requireApproval: z.array(z.string()).default([
      'send_cold_email_over_100',
      'launch_workflow_test',
      'validate_idea',
      'kill_idea',
      'weekly_strategy'
    ])
  })
});

export type FounderIntent = z.infer<typeof FounderIntentSchema>;

export const DEFAULT_FOUNDER_INTENT: FounderIntent = FounderIntentSchema.parse({});
```

---

## Part 8: File Memory System

For long-running agents, we use file-based memory to persist state across sessions.

```typescript
// memory/index.ts

import * as fs from 'fs/promises';
import * as path from 'path';

const MEMORY_DIR = './memory';

export interface AgentMemory {
  agentType: string;
  sessionId: string;
  progress: string;
  completedSteps: string[];
  nextSteps: string[];
  artifacts: Record<string, string>;
  errors: string[];
  lastUpdated: Date;
}

export async function initializeMemory(agentType: string, sessionId: string): Promise<AgentMemory> {
  const memory: AgentMemory = {
    agentType,
    sessionId,
    progress: 'Starting',
    completedSteps: [],
    nextSteps: [],
    artifacts: {},
    errors: [],
    lastUpdated: new Date()
  };

  await saveMemory(memory);
  return memory;
}

export async function loadMemory(sessionId: string): Promise<AgentMemory | null> {
  const filePath = path.join(MEMORY_DIR, `${sessionId}.json`);
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export async function saveMemory(memory: AgentMemory): Promise<void> {
  memory.lastUpdated = new Date();
  const filePath = path.join(MEMORY_DIR, `${memory.sessionId}.json`);
  await fs.mkdir(MEMORY_DIR, { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(memory, null, 2));
}

export async function updateProgress(
  sessionId: string,
  update: Partial<AgentMemory>
): Promise<void> {
  const memory = await loadMemory(sessionId);
  if (memory) {
    Object.assign(memory, update);
    await saveMemory(memory);
  }
}

// Structured memory files per idea
export async function getIdeaMemory(ideaId: string): Promise<{
  research: any;
  experiments: any;
  progress: any;
}> {
  const dir = path.join(MEMORY_DIR, 'ideas', ideaId);

  return {
    research: await readJsonFile(path.join(dir, 'research.json')),
    experiments: await readJsonFile(path.join(dir, 'experiments.json')),
    progress: await readJsonFile(path.join(dir, 'progress.json'))
  };
}

async function readJsonFile(filePath: string): Promise<any> {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}
```

---

## Part 9: Validation Pipeline Flow

Here's how an idea flows through the system:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         SIGNAL DISCOVERY                                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   [Reddit] [Twitter] [G2] [LinkedIn] [HN]                               │
│        │       │       │       │       │                                 │
│        └───────┴───────┴───────┴───────┘                                │
│                        │                                                 │
│                        ▼                                                 │
│              ┌─────────────────┐                                        │
│              │ Signal Scanner  │ (L1 Agent, every 6h)                   │
│              │ Agent           │                                        │
│              └────────┬────────┘                                        │
│                       │                                                  │
│                       ▼                                                  │
│              ┌─────────────────┐                                        │
│              │ Signal Queue    │ (L0 Database)                          │
│              │ (scored 1-5)    │                                        │
│              └────────┬────────┘                                        │
│                       │                                                  │
└───────────────────────┼──────────────────────────────────────────────────┘
                        │
┌───────────────────────┼──────────────────────────────────────────────────┐
│                       ▼          CLUSTERING & PRIORITIZATION             │
├─────────────────────────────────────────────────────────────────────────┤
│              ┌─────────────────┐                                        │
│              │ Discovery       │ (L5 Agent, daily)                      │
│              │ Director        │                                        │
│              └────────┬────────┘                                        │
│                       │                                                  │
│           ┌───────────┼───────────┐                                     │
│           ▼           ▼           ▼                                     │
│     ┌──────────┐ ┌──────────┐ ┌──────────┐                             │
│     │ Cluster  │ │ Cluster  │ │ Cluster  │                             │
│     │ "CRM     │ │ "expense │ │ "support │                             │
│     │ pain"    │ │ tracking"│ │ tickets" │                             │
│     └────┬─────┘ └────┬─────┘ └────┬─────┘                             │
│          │            │            │                                    │
│          └────────────┼────────────┘                                    │
│                       │                                                  │
│                       ▼                                                  │
│              ┌─────────────────┐                                        │
│              │ Research Queue  │ (prioritized by signal strength)       │
│              └────────┬────────┘                                        │
│                       │                                                  │
└───────────────────────┼──────────────────────────────────────────────────┘
                        │
┌───────────────────────┼──────────────────────────────────────────────────┐
│                       ▼          DEEP RESEARCH                           │
├─────────────────────────────────────────────────────────────────────────┤
│              ┌─────────────────┐                                        │
│              │ Market Research │ (L2 Agent, per cluster)                │
│              │ Agent           │                                        │
│              └────────┬────────┘                                        │
│                       │                                                  │
│                       │ Uses: web_search, g2_reviews, reddit,           │
│                       │       linkedin_jobs, competitor_analysis         │
│                       │                                                  │
│                       ▼                                                  │
│              ┌─────────────────┐                                        │
│              │ Research Report │                                        │
│              │ - Problem def   │                                        │
│              │ - Competitors   │                                        │
│              │ - ICP profile   │                                        │
│              │ - ARPU estimate │                                        │
│              │ - Agent fit     │                                        │
│              │ - Recommendation│                                        │
│              └────────┬────────┘                                        │
│                       │                                                  │
│          ┌────────────┼────────────┐                                    │
│          ▼            ▼            ▼                                    │
│      [PURSUE]      [PARK]      [KILL]                                   │
│          │                                                               │
└──────────┼───────────────────────────────────────────────────────────────┘
           │
┌──────────┼───────────────────────────────────────────────────────────────┐
│          ▼                    VALIDATION EXPERIMENTS                     │
├─────────────────────────────────────────────────────────────────────────┤
│   ┌─────────────────┐                                                   │
│   │ Idea created    │ (state: TESTING)                                  │
│   └────────┬────────┘                                                   │
│            │                                                             │
│            ▼                                                             │
│   ┌─────────────────┐                                                   │
│   │ Validation      │ (L5 Agent, daily)                                 │
│   │ Controller      │                                                   │
│   └────────┬────────┘                                                   │
│            │                                                             │
│   ┌────────┴────────────────────────────────────┐                       │
│   │                                              │                       │
│   ▼                                              ▼                       │
│ ┌───────────────┐                         ┌───────────────┐             │
│ │ EXPERIMENT 1  │                         │ EXPERIMENT 2  │             │
│ │ Landing Page  │                         │ Cold Outreach │             │
│ │               │                         │               │             │
│ │ Demand Tester │                         │ Demand Tester │             │
│ │ Agent builds  │                         │ Agent builds  │             │
│ │ & deploys page│                         │ prospect list │             │
│ │               │                         │ & sends emails│             │
│ └───────┬───────┘                         └───────┬───────┘             │
│         │                                         │                      │
│         ▼                                         ▼                      │
│   [500 visitors]                           [100 emails]                  │
│   [25 signups]                             [12 replies]                  │
│   [5% rate ✓]                              [8 positive ✓]               │
│         │                                         │                      │
│         └─────────────────┬───────────────────────┘                     │
│                           │                                              │
│                           ▼                                              │
│                  ┌─────────────────┐                                    │
│                  │ Response        │ (L1 Agent)                         │
│                  │ Analyzer        │                                    │
│                  └────────┬────────┘                                    │
│                           │                                              │
│              ┌────────────┼────────────┐                                │
│              ▼            ▼            ▼                                │
│         [PASSED]    [FAILED]    [INCONCLUSIVE]                          │
│              │                                                           │
└──────────────┼───────────────────────────────────────────────────────────┘
               │
┌──────────────┼───────────────────────────────────────────────────────────┐
│              ▼                    WORKFLOW TEST                          │
├─────────────────────────────────────────────────────────────────────────┤
│   ┌─────────────────┐                                                   │
│   │ EXPERIMENT 3    │                                                   │
│   │ Workflow Test   │ (Requires human approval)                         │
│   │                 │                                                   │
│   │ Manual service  │                                                   │
│   │ for 5-10 real   │                                                   │
│   │ customers       │                                                   │
│   └────────┬────────┘                                                   │
│            │                                                             │
│            ▼                                                             │
│   [Value delivered: $350/customer avg]                                  │
│   [Time per customer: 2 hours]                                          │
│   [Automatable: 75%]                                                    │
│            │                                                             │
│            ▼                                                             │
│      ┌──────────┐                                                       │
│      │ VALIDATED│ → Create Product in Portfolio                         │
│      └──────────┘                                                       │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Part 10: Implementation Roadmap

### Phase 1: Foundation (Week 1-2)

1. **Set up Claude Agent SDK**
   - Install TypeScript SDK
   - Configure API credentials
   - Create basic agent runner

2. **Update Database Schema**
   - Add new tables (Signal, SignalCluster, ResearchTask, Experiment, etc.)
   - Run migrations
   - Seed with test data

3. **Create Core Tools**
   - Memory tools (read/write progress)
   - Database tools (CRUD operations)
   - Web tools (search, fetch, scrape)

4. **Build Signal Scanner (L1)**
   - Implement source scanners (Reddit, Twitter, G2)
   - Signal scoring logic
   - Store to database

### Phase 2: Research Pipeline (Week 3-4)

5. **Build Discovery Director (L5)**
   - Signal clustering logic
   - Research task assignment
   - Priority scoring

6. **Build Market Research Agent (L2)**
   - Web search integration
   - Competitor analysis
   - Research report generation

7. **File Memory System**
   - Progress tracking
   - Artifact storage
   - Resume capability

### Phase 3: Validation System (Week 5-6)

8. **Build Validation Controller (L5)**
   - Experiment design logic
   - Auto-kill rules
   - State machine management

9. **Build Demand Test Agent (L2)**
   - Landing page generation
   - Cold email system
   - Metrics tracking

10. **Build Response Analyzer (L1)**
    - Reply classification
    - Sentiment analysis
    - Metric calculation

### Phase 4: Portfolio Management (Week 7-8)

11. **Build Portfolio Strategist (L5)**
    - Resource allocation
    - Weekly strategy generation
    - Decision escalation

12. **Update Founder Dashboard**
    - Real experiment metrics
    - Pending decisions queue
    - Portfolio health view

13. **Scheduling System**
    - Cron job integration
    - Agent coordination
    - Error handling

### Phase 5: Refinement (Week 9+)

14. **Learning Loop**
    - Track experiment outcomes
    - Improve signal scoring
    - Refine ICP targeting

15. **Autonomy Expansion**
    - Reduce approval requirements
    - Increase agent authority
    - Build trust over time

---

## Part 11: Key Differences from Current System

| Aspect | Current | Redesigned |
|--------|---------|------------|
| **Agents** | TypeScript functions | Claude instances with reasoning |
| **Signals** | Apify scrapers | Multi-source scanner agent |
| **Scoring** | Keyword matching | LLM analysis + real metrics |
| **Experiments** | Text descriptions | Real landing pages + emails |
| **Validation** | Simulated | Actual customer responses |
| **Decisions** | Manual triggers | Autonomous within bounds |
| **Memory** | Database only | Database + file memory |
| **Learning** | None | Outcome-based improvement |

---

## Part 12: Success Metrics

The redesigned system is working when:

1. **Signal Quality**: >50% of forwarded signals lead to research tasks
2. **Research Hit Rate**: >20% of researched themes become PURSUE ideas
3. **Experiment Velocity**: Running 3-5 experiments per week
4. **Validation Accuracy**: <10% false positive rate on VALIDATED ideas
5. **Autonomy**: <30 minutes/day of founder decision time
6. **Pipeline Health**: Always have 5+ ideas in TESTING state
7. **Cost Efficiency**: <$500/month in experiment costs
8. **Time to Validation**: <4 weeks from signal to VALIDATED/KILLED

---

## Conclusion

This redesign transforms founderOS from a "founder dashboard with some automation" into a **truly autonomous business discovery machine**. The key shifts are:

1. **Real agents** that reason and act, not just functions
2. **Real validation** with actual customers, not just scoring
3. **Autonomous operation** within founder-defined bounds
4. **Learning and improvement** based on outcomes
5. **Parallel execution** for faster iteration

The founder's role shifts from "running the system" to "setting intent and approving major decisions" - exactly the goal of building agent-native products that run nearly autonomously.
