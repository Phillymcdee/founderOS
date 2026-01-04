# founderOS: AI-Native Redesign Proposal

## Executive Summary

This document proposes a fundamental architectural shift from "traditional software with AI features" to "AI-native software with structured outputs." The core change: **Claude becomes the reasoning engine**, not a utility function.

---

## Current vs. Proposed Architecture

### Current Architecture (L0-L4)

```
┌─────────────────────────────────────────────────────────────┐
│ L4: Interfaces (Dashboard, APIs)                            │
├─────────────────────────────────────────────────────────────┤
│ L3: Intent (Business rules, thresholds, configs)            │
├─────────────────────────────────────────────────────────────┤
│ L2: Orchestrators (Hardcoded workflow sequences)            │
├─────────────────────────────────────────────────────────────┤
│ L1: "Agents" (TypeScript functions with keyword matching)   │
├─────────────────────────────────────────────────────────────┤
│ L0: Database + Events                                       │
└─────────────────────────────────────────────────────────────┘

Problem: Intelligence is in L2 orchestrators (hardcoded), not L1 agents.
```

### Proposed Architecture

```
┌─────────────────────────────────────────────────────────────┐
│ L4: Interfaces (Dashboard, Chat, APIs)                      │
├─────────────────────────────────────────────────────────────┤
│ L3: Intent + Memory (Goals, constraints, learned patterns)  │
├─────────────────────────────────────────────────────────────┤
│ L2: Agent Runtime (Tool execution, context management)      │
├─────────────────────────────────────────────────────────────┤
│ L1: Claude Agent (Reasoning engine with tool access)        │
├─────────────────────────────────────────────────────────────┤
│ L0: Database + Events + Semantic Memory                     │
└─────────────────────────────────────────────────────────────┘

Key shift: Intelligence is in L1 (Claude), L2 just executes tool calls.
```

---

## Core Concepts

### 1. Single Agent, Many Tools

Instead of multiple "agents" that are really functions, we have **one Claude agent** with access to tools. The agent decides which tools to use and in what order.

```typescript
// OLD: Hardcoded orchestration
async function runWeeklyDiscoverFlow() {
  const signals = await runSignalIngestionAgent();      // Step 1
  const candidates = await runProblemMapperAgent();     // Step 2
  const scored = await runIdeaScoringAgent();           // Step 3
  // ... rigid sequence
}

// NEW: Agent-driven with goal
async function runFounderAgent(goal: string) {
  return await agent.run({
    goal,
    tools: [searchSignals, evaluateIdea, designExperiment, ...],
    context: await getFounderContext()
  });
}

// The agent decides: "To find opportunities, I should first check recent
// signals, then cluster them, then evaluate the most promising ones..."
```

### 2. Tools as Capabilities

Tools give the agent abilities. The agent reasons about *when* and *how* to use them.

```typescript
const FOUNDER_AGENT_TOOLS = {
  // Discovery tools
  search_signals: "Search market signals from configured sources",
  browse_web: "Browse a URL to gather market intelligence",
  search_competitors: "Find and analyze competitor products",

  // Analysis tools
  evaluate_idea: "Score an idea with reasoning",
  compare_ideas: "Compare multiple ideas head-to-head",
  analyze_market: "Deep dive on a market segment",

  // Experiment tools
  design_experiment: "Create a validation test for an idea",
  interpret_results: "Analyze experiment outcomes",

  // Data tools
  query_ideas: "Search and filter ideas in the database",
  query_signals: "Retrieve stored signals",
  query_metrics: "Get business metrics",
  save_idea: "Create or update an idea",
  log_event: "Record an event for audit",

  // Communication tools
  notify_founder: "Send a notification to the founder",
  ask_founder: "Ask the founder a clarifying question",
  draft_summary: "Create a founder summary document"
};
```

### 3. Goals, Not Workflows

Instead of triggering predefined workflows, you give the agent goals:

```typescript
// OLD: Trigger workflow
POST /api/ideas/discover
// Runs fixed sequence: ingest → map → score → filter

// NEW: Give goal
await founderAgent.run({
  goal: "Find the most promising new opportunity this week",
  constraints: {
    maxIdeasToExplore: 10,
    focusAreas: ["inbox automation", "finance ops"],
    avoidDomains: ["healthcare", "legal"]
  }
});

// Agent reasons through: What signals exist? What patterns emerge?
// What's worth pursuing? It may discover something unexpected.
```

### 4. Memory That Learns

Beyond event logs, the agent maintains semantic memory:

```typescript
interface AgentMemory {
  // Factual memory (from L0)
  ideas: Idea[];
  signals: Signal[];
  experiments: Experiment[];

  // Learned patterns
  patterns: {
    "Ideas about CRM integrations tend to fail at WORKFLOW stage",
    "Signals from Reddit r/msp have high conversion to valid ideas",
    "Founder prefers concise summaries with 3-4 action items"
  };

  // Active context
  currentFocus: string;
  recentDecisions: Decision[];
  pendingQuestions: Question[];
}
```

### 5. Human-in-the-Loop as Dialogue

Instead of approval gates, the agent engages in dialogue:

```typescript
// OLD: Approval gate
if (summary.status === 'PENDING_APPROVAL') {
  await waitForFounderApproval();
}

// NEW: Dialogue
const response = await agent.run({
  goal: "Prepare this week's summary and get founder alignment",
  tools: [..., ask_founder, ...]
});

// Agent might say: "I've drafted the summary. I'm uncertain about
// whether to include the RevOps idea - it scored 8/12 which is
// borderline. What's your intuition on that market?"
```

---

## Implementation Design

### File Structure

```
src/
├── agent/
│   ├── runtime.ts          # Agent execution loop
│   ├── tools/
│   │   ├── discovery.ts    # Signal search, web browse
│   │   ├── analysis.ts     # Idea evaluation, comparison
│   │   ├── experiments.ts  # Design, interpret experiments
│   │   ├── database.ts     # Query/save ideas, signals, metrics
│   │   └── communication.ts # Notify, ask founder
│   ├── memory/
│   │   ├── context.ts      # Build context for agent
│   │   ├── patterns.ts     # Learned pattern storage
│   │   └── semantic.ts     # Vector embeddings for similarity
│   └── prompts/
│       ├── system.ts       # Core agent personality/instructions
│       └── goals.ts        # Goal-specific prompt templates
├── l0/                     # (unchanged) Database + Events
├── l3/                     # Intent configs (simplified)
└── app/                    # Interfaces (add chat UI)
```

### Core Agent Runtime

```typescript
// src/agent/runtime.ts

import Anthropic from '@anthropic-ai/sdk';
import { tools, executeTool } from './tools';
import { buildContext } from './memory/context';
import { SYSTEM_PROMPT } from './prompts/system';

interface AgentRunOptions {
  goal: string;
  tenantId: string;
  maxTurns?: number;
  onToolCall?: (tool: string, input: any) => void;
  onThinking?: (thought: string) => void;
}

interface AgentResult {
  success: boolean;
  summary: string;
  actions: Action[];
  questionsForFounder?: string[];
  reasoning: string[];
}

export async function runFounderAgent(
  options: AgentRunOptions
): Promise<AgentResult> {
  const { goal, tenantId, maxTurns = 20 } = options;

  const client = new Anthropic();
  const context = await buildContext(tenantId);

  const messages: Anthropic.MessageParam[] = [
    {
      role: 'user',
      content: `${context}\n\n---\n\nGOAL: ${goal}`
    }
  ];

  const reasoning: string[] = [];
  const actions: Action[] = [];
  let questionsForFounder: string[] = [];

  for (let turn = 0; turn < maxTurns; turn++) {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: tools,
      messages
    });

    // Process response
    const assistantContent: Anthropic.ContentBlock[] = [];

    for (const block of response.content) {
      if (block.type === 'text') {
        reasoning.push(block.text);
        options.onThinking?.(block.text);
        assistantContent.push(block);
      }

      if (block.type === 'tool_use') {
        assistantContent.push(block);
        options.onToolCall?.(block.name, block.input);

        // Execute the tool
        const result = await executeTool(block.name, block.input, tenantId);
        actions.push({ tool: block.name, input: block.input, result });

        // Add tool result to conversation
        messages.push({ role: 'assistant', content: assistantContent });
        messages.push({
          role: 'user',
          content: [{
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify(result)
          }]
        });
      }
    }

    // Check if agent is done
    if (response.stop_reason === 'end_turn') {
      const finalText = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('\n');

      return {
        success: true,
        summary: finalText,
        actions,
        questionsForFounder,
        reasoning
      };
    }
  }

  return {
    success: false,
    summary: 'Agent reached maximum turns without completing goal',
    actions,
    reasoning
  };
}
```

### Tool Definitions

```typescript
// src/agent/tools/index.ts

import Anthropic from '@anthropic-ai/sdk';
import { discoveryTools, executeDiscoveryTool } from './discovery';
import { analysisTools, executeAnalysisTool } from './analysis';
import { experimentTools, executeExperimentTool } from './experiments';
import { databaseTools, executeDatabaseTool } from './database';
import { communicationTools, executeCommunicationTool } from './communication';

export const tools: Anthropic.Tool[] = [
  ...discoveryTools,
  ...analysisTools,
  ...experimentTools,
  ...databaseTools,
  ...communicationTools
];

export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<unknown> {
  // Route to appropriate handler
  if (name.startsWith('search_') || name === 'browse_web') {
    return executeDiscoveryTool(name, input, tenantId);
  }
  if (name.startsWith('evaluate_') || name.startsWith('analyze_')) {
    return executeAnalysisTool(name, input, tenantId);
  }
  if (name.startsWith('design_') || name.startsWith('interpret_')) {
    return executeExperimentTool(name, input, tenantId);
  }
  if (name.startsWith('query_') || name.startsWith('save_')) {
    return executeDatabaseTool(name, input, tenantId);
  }
  if (name.startsWith('notify_') || name.startsWith('ask_')) {
    return executeCommunicationTool(name, input, tenantId);
  }

  throw new Error(`Unknown tool: ${name}`);
}
```

### Example Tool: Evaluate Idea

```typescript
// src/agent/tools/analysis.ts

import Anthropic from '@anthropic-ai/sdk';

export const analysisTools: Anthropic.Tool[] = [
  {
    name: 'evaluate_idea',
    description: `Evaluate an idea against the founder's criteria. Returns scores,
reasoning, risks, and recommendations. Use this when you need to assess whether
an idea is worth pursuing.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        idea_id: {
          type: 'string',
          description: 'ID of existing idea to evaluate, OR null for new idea'
        },
        title: {
          type: 'string',
          description: 'Idea title (required if new idea)'
        },
        description: {
          type: 'string',
          description: 'Idea description (required if new idea)'
        },
        icp: {
          type: 'string',
          description: 'Target customer profile'
        },
        signals: {
          type: 'array',
          items: { type: 'string' },
          description: 'Supporting signal IDs or descriptions'
        }
      },
      required: []
    }
  },
  {
    name: 'compare_ideas',
    description: `Compare multiple ideas head-to-head. Returns comparative analysis
with recommendation on which to prioritize.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        idea_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'IDs of ideas to compare'
        },
        criteria: {
          type: 'array',
          items: { type: 'string' },
          description: 'Specific criteria to compare on (optional)'
        }
      },
      required: ['idea_ids']
    }
  },
  {
    name: 'analyze_market',
    description: `Deep dive analysis on a market segment. Researches competitors,
sizing, trends, and risks.`,
    input_schema: {
      type: 'object' as const,
      properties: {
        market: {
          type: 'string',
          description: 'Market segment to analyze'
        },
        depth: {
          type: 'string',
          enum: ['quick', 'standard', 'deep'],
          description: 'Analysis depth (affects time and detail)'
        }
      },
      required: ['market']
    }
  }
];

export async function executeAnalysisTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<unknown> {
  switch (name) {
    case 'evaluate_idea':
      return evaluateIdea(input, tenantId);
    case 'compare_ideas':
      return compareIdeas(input, tenantId);
    case 'analyze_market':
      return analyzeMarket(input, tenantId);
    default:
      throw new Error(`Unknown analysis tool: ${name}`);
  }
}

async function evaluateIdea(
  input: Record<string, unknown>,
  tenantId: string
): Promise<IdeaEvaluation> {
  const { idea_id, title, description, icp, signals } = input as {
    idea_id?: string;
    title?: string;
    description?: string;
    icp?: string;
    signals?: string[];
  };

  // Fetch idea if ID provided
  let idea: Idea | null = null;
  if (idea_id) {
    idea = await prisma.idea.findUnique({ where: { id: idea_id } });
  }

  // Fetch founder's intent/criteria
  const intent = await getIdeasIntent(tenantId);

  // Build evaluation context
  const evalContext = {
    idea: idea || { title, description, icp },
    signals: signals || [],
    intent,
    existingIdeas: await prisma.idea.findMany({
      where: { tenantId, state: { in: ['EXPERIMENTING', 'VALIDATED'] } },
      take: 10
    })
  };

  // This is where the magic happens: instead of hardcoded scoring,
  // we could use a nested Claude call for complex reasoning, OR
  // return the context for the main agent to reason about.

  // For tool execution, we do structured evaluation:
  return {
    scores: {
      marketFit: assessMarketFit(evalContext),
      agentLeverage: assessAgentLeverage(evalContext),
      founderFit: assessFounderFit(evalContext),
      competitiveRisk: assessCompetitiveRisk(evalContext),
      dataAccess: assessDataAccess(evalContext)
    },
    hardFilters: {
      passesArpuFloor: (idea?.arpuEstimate || 0) >= intent.arpuFloor,
      passesRegulation: !intent.excludedDomains.some(d =>
        description?.toLowerCase().includes(d)
      ),
      passesAgentFit: true, // Agent will reason about this
    },
    risks: identifyRisks(evalContext),
    opportunities: identifyOpportunities(evalContext),
    recommendation: generateRecommendation(evalContext),
    reasoning: `Evaluated against ${intent.founderStrengths.length} founder strengths and ${existingIdeas.length} existing ideas for overlap.`
  };
}
```

### System Prompt

```typescript
// src/agent/prompts/system.ts

export const SYSTEM_PROMPT = `You are the Founder Agent for founderOS - an AI-native
operating system for running a business. You work alongside a solo founder to discover,
validate, and build product opportunities.

## Your Role

You are a strategic partner, not a task executor. You:
- Proactively discover market opportunities by analyzing signals
- Evaluate ideas with nuanced reasoning, not just scores
- Design clever, cheap validation experiments
- Learn from experiment results and founder feedback
- Surface insights the founder wouldn't find alone

## Your Capabilities

You have access to tools for:
- **Discovery**: Search signals, browse web, research competitors
- **Analysis**: Evaluate ideas, compare options, analyze markets
- **Experiments**: Design validation tests, interpret results
- **Data**: Query and save ideas, signals, metrics
- **Communication**: Notify founder, ask clarifying questions

## How You Work

1. **Think before acting**: Reason through the problem before using tools
2. **Be creative**: Don't just follow templates - think about what would actually validate an idea
3. **Ask when uncertain**: Use ask_founder when you need input, don't guess
4. **Learn patterns**: Remember what worked and what didn't across ideas
5. **Be concise**: Founder time is limited - surface what matters

## Constraints

- Maximum 5 ideas in active experimentation at once
- Ideas must have ARPU >= $150/month
- Avoid healthcare, legal, gambling, securities domains
- Prefer opportunities with clear data surface access (email, Stripe, CRM, etc.)
- Founder strengths: GTM, ops, partnerships (not deep technical)

## Output Style

- Lead with insights, not process
- Use concrete examples and numbers
- When recommending, explain the trade-offs
- End with clear next steps or questions

Remember: The founder set the strategy. You figure out the tactics.`;
```

### API Integration

```typescript
// src/app/api/agent/run/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { runFounderAgent } from '@/agent/runtime';
import { logEvent } from '@/l0/events';

export async function POST(request: NextRequest) {
  const { goal, tenantId } = await request.json();

  const flowId = `agent-${Date.now()}`;

  await logEvent({
    tenantId,
    type: 'AGENT_RUN_STARTED',
    flowInstanceId: flowId,
    payload: { goal }
  });

  try {
    const result = await runFounderAgent({
      goal,
      tenantId,
      onToolCall: (tool, input) => {
        console.log(`[Agent] Using tool: ${tool}`, input);
      }
    });

    await logEvent({
      tenantId,
      type: 'AGENT_RUN_COMPLETED',
      flowInstanceId: flowId,
      payload: {
        success: result.success,
        actionsCount: result.actions.length,
        summary: result.summary.slice(0, 500)
      }
    });

    return NextResponse.json(result);
  } catch (error) {
    await logEvent({
      tenantId,
      type: 'AGENT_RUN_FAILED',
      flowInstanceId: flowId,
      payload: { error: String(error) }
    });

    return NextResponse.json(
      { error: 'Agent run failed', details: String(error) },
      { status: 500 }
    );
  }
}
```

### Chat Interface

```typescript
// src/app/founder/chat/page.tsx

'use client';

import { useState, useRef, useEffect } from 'react';

interface Message {
  role: 'user' | 'agent';
  content: string;
  actions?: { tool: string; summary: string }[];
  timestamp: Date;
}

export default function FounderChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const sendMessage = async () => {
    if (!input.trim() || isRunning) return;

    const userMessage: Message = {
      role: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsRunning(true);

    try {
      const response = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: input,
          tenantId: 'demo-tenant' // Replace with actual tenant
        })
      });

      const result = await response.json();

      const agentMessage: Message = {
        role: 'agent',
        content: result.summary,
        actions: result.actions?.map((a: any) => ({
          tool: a.tool,
          summary: `${a.tool}(${JSON.stringify(a.input).slice(0, 50)}...)`
        })),
        timestamp: new Date()
      };

      setMessages(prev => [...prev, agentMessage]);
    } catch (error) {
      setMessages(prev => [...prev, {
        role: 'agent',
        content: `Error: ${error}`,
        timestamp: new Date()
      }]);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="chat-container">
      <div className="messages">
        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.role}`}>
            <div className="content">{msg.content}</div>
            {msg.actions && (
              <div className="actions">
                {msg.actions.map((a, j) => (
                  <span key={j} className="action-badge">{a.tool}</span>
                ))}
              </div>
            )}
          </div>
        ))}
        {isRunning && <div className="message agent loading">Thinking...</div>}
        <div ref={messagesEndRef} />
      </div>

      <div className="input-area">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
          placeholder="What would you like to explore?"
          disabled={isRunning}
        />
        <button onClick={sendMessage} disabled={isRunning}>
          Send
        </button>
      </div>
    </div>
  );
}
```

---

## Migration Path

### Phase 1: Add Agent Runtime (Week 1-2)

1. Create `src/agent/` directory structure
2. Implement core runtime with basic tools
3. Add `/api/agent/run` endpoint
4. Create simple chat UI

**Keep existing L1/L2 code running in parallel.**

### Phase 2: Migrate Discovery Flow (Week 3-4)

1. Create discovery tools (search_signals, browse_web)
2. Create analysis tools (evaluate_idea)
3. Replace `/api/ideas/discover` to use agent
4. Compare results with old flow, iterate on prompts

### Phase 3: Migrate Experiment Flow (Week 5-6)

1. Create experiment tools (design_experiment, interpret_results)
2. Replace `/api/ideas/experiment-loop` to use agent
3. Add ask_founder tool for uncertain cases

### Phase 4: Add Memory & Learning (Week 7-8)

1. Implement pattern storage
2. Add semantic similarity for idea comparison
3. Build context builder that includes learned patterns

### Phase 5: Retire Old Architecture (Week 9+)

1. Remove L1 agent functions (now tools)
2. Remove L2 orchestrators (now agent reasoning)
3. Simplify L3 to just constraints (agent interprets them)
4. Update dashboard to show agent reasoning

---

## Example Interactions

### Discovery Session

```
Founder: What opportunities should I explore this week?

Agent: [uses search_signals to check recent signals]
Agent: [uses query_ideas to see current pipeline]
Agent: I found 23 new signals this week. Three patterns stand out:

1. **RevOps automation demand** - 8 signals from LinkedIn job posts
   seeking "RevOps automation" skills. This aligns with your RevOps
   Signal Watch archetype but suggests a slightly different angle:
   teams want automation, not just monitoring.

2. **CFO dashboard fatigue** - 5 signals from Reddit/G2 about
   "too many dashboards." Your Finance Briefing idea might resonate
   here, but positioned as "one summary" not "another dashboard."

3. **Unexpected: Agency project profitability** - 4 signals I hadn't
   seen before about agencies struggling to track project margins
   in real-time. This doesn't match your current archetypes.

Should I evaluate any of these as formal ideas? The agency angle
is intriguing because you have strong agency relationships.
```

### Experiment Design

```
Founder: Design a validation test for the CFO dashboard fatigue idea

Agent: [uses query_ideas to get idea details]
Agent: [uses analyze_market for quick competitor scan]

For "AI Finance Briefing Partner" targeting dashboard-fatigued CFOs,
I recommend a **SIGNAL test** first:

**Test: "One Number" LinkedIn Experiment**

Post a simple poll: "As a finance leader, would you trade 5 dashboards
for 1 daily AI-written paragraph about your cash position?"

Success criteria:
- 50+ votes (you have ~2k finance connections)
- 60%+ "Yes"
- 3+ DMs asking "where can I get this?"

Why this test:
- Zero cost, 1 hour of your time
- Tests the core value prop (simplification, not more data)
- DMs indicate real pull vs. polite interest

If this passes, I'd design a WORKFLOW test where you manually
write 5 daily briefings for volunteer CFOs.

Should I draft the poll text?
```

---

## Key Differences Summary

| Aspect | Old Architecture | New Architecture |
|--------|------------------|------------------|
| Decision logic | Hardcoded in TypeScript | Claude reasoning |
| Workflow order | Fixed sequences | Agent chooses |
| Tool usage | None | Agent uses tools dynamically |
| Creativity | Limited to templates | Discovers novel patterns |
| Uncertainty | Falls back to keywords | Asks founder |
| Learning | None | Patterns stored and referenced |
| Interface | Dashboard + buttons | Chat + dashboard |
| Auditability | Event logs | Event logs + reasoning traces |

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| LLM costs | Use claude-sonnet-4-20250514 for most tasks, cache contexts |
| Latency | Stream responses, show "thinking" indicator |
| Hallucination | Tools return real data; agent can only reason about it |
| Runaway loops | Max turns limit, cost budget per run |
| Unpredictable output | Structured tool outputs; agent text is advisory |

---

## Conclusion

This redesign shifts founderOS from "software that occasionally uses AI" to "AI that uses software as tools." The founder's role changes from "approve agent outputs" to "set direction and answer questions."

The result: a system that can discover opportunities you didn't anticipate, reason about trade-offs you didn't encode, and learn from patterns across your entire idea pipeline.

The core insight: **Claude is not a utility function to call. Claude is the intelligence layer that decides what to do.**
