/**
 * FounderOS Agent Orchestrator
 *
 * Main entry point for the agent system. Coordinates all agents,
 * manages scheduling, and provides the interface for the rest of the app.
 *
 * This is designed to work with Claude Agent SDK but can also run
 * with direct Anthropic API calls during development.
 */

import Anthropic from '@anthropic-ai/sdk';
import { PrismaClient } from '@prisma/client';
import {
  AgentConfig,
  AgentResult,
  AgentSession,
  FounderIntent,
  PortfolioState,
  Signal,
  SignalCluster,
  Idea,
  ExperimentRecord,
  PendingDecision
} from './types';

// L5 Agents
import {
  PortfolioStrategistConfig,
  buildPortfolioStrategistPrompt
} from './l5/portfolioStrategist';
import {
  DiscoveryDirectorConfig,
  buildDiscoveryDirectorPrompt
} from './l5/discoveryDirector';
import {
  ValidationControllerConfig,
  buildValidationControllerPrompt
} from './l5/validationController';

// L2 Agents
import {
  MarketResearcherConfig,
  buildMarketResearcherPrompt
} from './l2/marketResearcher';
import {
  DemandTesterConfig,
  buildLandingPagePrompt,
  buildColdOutreachPrompt
} from './l2/demandTester';

// L1 Agents
import {
  SignalScannerConfig,
  buildSignalScannerPrompt,
  DEFAULT_SOURCE_CONFIGS
} from './l1/signalScanner';

// Memory
import {
  initializeAgentMemory,
  updateAgentMemory,
  getIdeaMemory,
  saveResearchReport,
  saveExperimentRecord,
  getRecentSignalThemes,
  saveStrategyMemo
} from '../memory';

// Default intent if none configured
const DEFAULT_FOUNDER_INTENT: FounderIntent = {
  portfolio: {
    targetAnnualProfit: 1000000,
    maxProducts: 4,
    maxWeeklyHours: 15,
    riskAppetite: 'balanced'
  },
  discovery: {
    targetMarkets: ['b2b-saas', 'agencies', 'creators'],
    excludedDomains: ['medical', 'securities', 'gambling', 'weapons'],
    minArpu: 150,
    minAgentFit: 2,
    signalSources: ['reddit', 'twitter', 'g2_reviews', 'linkedin_jobs', 'hacker_news']
  },
  validation: {
    experimentBudget: {
      perExperiment: 200,
      monthlyTotal: 2000
    },
    successThresholds: {
      landingPageSignupRate: 0.05,
      coldOutreachPositiveRate: 0.10,
      workflowValuePerCustomer: 200
    },
    autoKillRules: [
      { metric: 'signup_rate', threshold: 0.02, minSampleSize: 500 },
      { metric: 'positive_reply_rate', threshold: 0.05, minSampleSize: 100 }
    ]
  },
  autonomy: {
    autoApprove: [
      'scan_signals',
      'cluster_signals',
      'research_opportunity',
      'design_experiment',
      'launch_landing_page',
      'send_cold_email_under_100'
    ],
    requireApproval: [
      'send_cold_email_over_100',
      'launch_workflow_test',
      'validate_idea',
      'kill_idea',
      'weekly_strategy'
    ]
  }
};

export class FounderOSOrchestrator {
  private anthropic: Anthropic;
  private db: PrismaClient;
  private tenantId: string;

  constructor(
    apiKey: string,
    db: PrismaClient,
    tenantId: string
  ) {
    this.anthropic = new Anthropic({ apiKey });
    this.db = db;
    this.tenantId = tenantId;
  }

  // ============ AGENT EXECUTION ============

  /**
   * Run an agent with the given prompt and config
   */
  private async runAgent(
    config: AgentConfig,
    prompt: string,
    sessionId?: string
  ): Promise<AgentResult> {
    const session = sessionId || `${config.name.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;

    // Initialize memory
    await initializeAgentMemory(config.name, session);

    try {
      // Call Claude
      const response = await this.anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 8192,
        system: config.systemPrompt,
        messages: [{ role: 'user', content: prompt }]
      });

      // Extract text response
      const output = response.content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join('\n');

      // Update memory
      await updateAgentMemory(session, {
        progress: 'Completed',
        completedSteps: ['agent_execution']
      });

      // Log the session to database
      await this.db.agentSession.create({
        data: {
          tenantId: this.tenantId,
          agentType: config.name,
          state: 'COMPLETED',
          progressFile: `./memory/sessions/${session}.json`,
          inputTokens: response.usage?.input_tokens || 0,
          outputTokens: response.usage?.output_tokens || 0,
          completedAt: new Date()
        }
      });

      return {
        sessionId: session,
        success: true,
        output
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      await updateAgentMemory(session, {
        progress: 'Failed',
        errors: [errorMessage]
      });

      return {
        sessionId: session,
        success: false,
        error: errorMessage
      };
    }
  }

  // ============ L5 AGENTS ============

  /**
   * Run the Portfolio Strategist agent (weekly)
   */
  async runPortfolioStrategist(): Promise<AgentResult> {
    // Load context
    const portfolioState = await this.loadPortfolioState();
    const experimentPipeline = await this.loadExperimentPipeline();
    const founderIntent = await this.loadFounderIntent();
    const weeklyMetrics = await this.loadWeeklyMetrics();
    const recentDecisions = await this.loadPendingDecisions();

    const prompt = buildPortfolioStrategistPrompt(
      portfolioState,
      experimentPipeline,
      founderIntent,
      weeklyMetrics,
      recentDecisions
    );

    const result = await this.runAgent(PortfolioStrategistConfig, prompt);

    // If successful, create pending decision for approval
    if (result.success && result.output) {
      await this.createPendingDecision({
        decisionType: 'weekly_strategy',
        context: result.output,
        options: ['approve', 'modify', 'reject'],
        recommendation: 'Review and approve the weekly strategy'
      });
    }

    return result;
  }

  /**
   * Run the Discovery Director agent (daily)
   */
  async runDiscoveryDirector(): Promise<AgentResult> {
    // Load unprocessed signals
    const signals = await this.db.ideaSignal.findMany({
      where: {
        tenantId: this.tenantId,
        // processedAt: null // Would need to add this field
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    // Load existing clusters
    const existingClusters: SignalCluster[] = []; // Would load from DB

    // Load discovery intent
    const founderIntent = await this.loadFounderIntent();

    // Load recent research tasks
    const recentResearchTasks: Array<{
      clusterId: string;
      theme: string;
      state: string;
      recommendation?: string;
    }> = []; // Would load from DB

    const prompt = buildDiscoveryDirectorPrompt(
      signals.map(s => ({
        id: s.id,
        tenantId: s.tenantId,
        source: s.source as any,
        sourceUrl: s.sourceUrl || undefined,
        rawContent: s.content,
        extractedPain: s.content.substring(0, 100), // Simplified
        score: 3, // Would be calculated
        createdAt: s.createdAt
      })),
      existingClusters,
      founderIntent.discovery,
      recentResearchTasks
    );

    return await this.runAgent(DiscoveryDirectorConfig, prompt);
  }

  /**
   * Run the Validation Controller agent (daily)
   */
  async runValidationController(): Promise<AgentResult> {
    // Load ideas in testing
    const ideas = await this.db.idea.findMany({
      where: {
        tenantId: this.tenantId,
        state: { in: ['SCORING', 'EXPERIMENTING'] }
      },
      include: {
        experiments: {
          include: { results: true }
        }
      }
    });

    // Transform to our types
    const ideasInTesting: Idea[] = ideas.map(idea => ({
      id: idea.id,
      tenantId: idea.tenantId,
      problemStatement: idea.problemStatement,
      targetIcp: idea.icp || 'Unknown',
      icpDetails: {
        title: 'Unknown',
        companySize: 'Unknown',
        industry: [],
        painPoints: [],
        currentSolutions: [],
        budget: 'Unknown',
        reachability: 'MEDIUM' as const
      },
      estimatedArpu: idea.arpu || undefined,
      agentFitScore: idea.agentLeverageScore || undefined,
      state: idea.state as any,
      experiments: idea.experiments.map(e => ({
        id: e.id,
        ideaId: e.ideaId,
        type: e.type as any,
        state: e.state as any,
        hypothesis: e.hypothesis || '',
        successCriteria: {
          metric: 'signup_rate',
          threshold: 0.05,
          minSampleSize: 500
        },
        budget: 100,
        results: [],
        verdict: e.result as any,
        startedAt: e.createdAt,
        completedAt: e.updatedAt
      })),
      createdAt: idea.createdAt,
      updatedAt: idea.updatedAt
    }));

    // Get running experiments
    const runningExperiments = ideasInTesting
      .flatMap(i => i.experiments)
      .filter(e => e.state === 'RUNNING');

    // Get completed experiments
    const completedExperiments = ideasInTesting
      .flatMap(i => i.experiments)
      .filter(e => e.state === 'COMPLETED' && !e.verdict);

    // Load validation intent and budget
    const founderIntent = await this.loadFounderIntent();
    const budgetStatus = {
      monthlyBudget: founderIntent.validation.experimentBudget.monthlyTotal,
      spent: 0, // Would calculate from DB
      remaining: founderIntent.validation.experimentBudget.monthlyTotal,
      experimentsRunning: runningExperiments.length
    };

    const prompt = buildValidationControllerPrompt(
      ideasInTesting,
      runningExperiments,
      completedExperiments,
      founderIntent.validation,
      budgetStatus
    );

    return await this.runAgent(ValidationControllerConfig, prompt);
  }

  // ============ L2 AGENTS ============

  /**
   * Run Market Research on a signal cluster
   */
  async runMarketResearch(clusterId: string): Promise<AgentResult> {
    // Would load cluster and signals from DB
    const cluster: SignalCluster = {
      id: clusterId,
      tenantId: this.tenantId,
      theme: 'expense-tracking-pain',
      signalCount: 5,
      avgScore: 4.2,
      state: 'RESEARCHING'
    };

    const signals: Signal[] = []; // Would load from DB

    const prompt = buildMarketResearcherPrompt(cluster, signals);

    const result = await this.runAgent(MarketResearcherConfig, prompt);

    // If successful, save research report
    if (result.success && result.output) {
      // Parse and save report
      // await saveResearchReport(clusterId, parsedReport);
    }

    return result;
  }

  /**
   * Run a demand test experiment
   */
  async runDemandTest(experimentId: string): Promise<AgentResult> {
    // Would load experiment and idea from DB
    const experiment = await this.db.ideaExperiment.findUnique({
      where: { id: experimentId },
      include: { idea: true }
    });

    if (!experiment) {
      return {
        sessionId: '',
        success: false,
        error: 'Experiment not found'
      };
    }

    const idea: Idea = {
      id: experiment.idea.id,
      tenantId: experiment.idea.tenantId,
      problemStatement: experiment.idea.problemStatement,
      targetIcp: experiment.idea.icp || 'Unknown',
      icpDetails: {
        title: 'Unknown',
        companySize: 'Unknown',
        industry: [],
        painPoints: [],
        currentSolutions: [],
        budget: 'Unknown',
        reachability: 'MEDIUM'
      },
      estimatedArpu: experiment.idea.arpu || undefined,
      agentFitScore: experiment.idea.agentLeverageScore || undefined,
      state: experiment.idea.state as any,
      experiments: [],
      createdAt: experiment.idea.createdAt,
      updatedAt: experiment.idea.updatedAt
    };

    const design = {
      ideaId: idea.id,
      type: experiment.type as any,
      hypothesis: experiment.hypothesis || 'Test demand for this solution',
      successCriteria: {
        metric: 'signup_rate',
        threshold: 0.05,
        minSampleSize: 500
      },
      budget: 100,
      estimatedDuration: '1 week'
    };

    let prompt: string;
    if (experiment.type === 'SIGNAL') {
      prompt = buildLandingPagePrompt(idea, design);
    } else if (experiment.type === 'WORKFLOW') {
      prompt = buildColdOutreachPrompt(idea, design);
    } else {
      prompt = buildLandingPagePrompt(idea, design);
    }

    return await this.runAgent(DemandTesterConfig, prompt);
  }

  // ============ L1 AGENTS ============

  /**
   * Run the Signal Scanner agent
   */
  async runSignalScanner(): Promise<AgentResult> {
    const founderIntent = await this.loadFounderIntent();
    const recentThemes = await getRecentSignalThemes();

    const prompt = buildSignalScannerPrompt(
      DEFAULT_SOURCE_CONFIGS,
      founderIntent.discovery,
      recentThemes
    );

    return await this.runAgent(SignalScannerConfig, prompt);
  }

  // ============ DATA LOADING ============

  private async loadPortfolioState(): Promise<PortfolioState> {
    // Would query actual product/subscription data
    return {
      products: [],
      totalMrr: 0,
      totalCustomers: 0,
      avgChurnRate: 0,
      ideasInPipeline: 0,
      experimentsRunning: 0
    };
  }

  private async loadExperimentPipeline(): Promise<{
    researching: number;
    testing: number;
    validated: number;
    killed: number;
  }> {
    const counts = await this.db.idea.groupBy({
      by: ['state'],
      where: { tenantId: this.tenantId },
      _count: true
    });

    const stateMap = counts.reduce((acc, c) => {
      acc[c.state] = c._count;
      return acc;
    }, {} as Record<string, number>);

    return {
      researching: stateMap['SCORING'] || 0,
      testing: stateMap['EXPERIMENTING'] || 0,
      validated: stateMap['VALIDATED'] || 0,
      killed: stateMap['KILLED'] || 0
    };
  }

  private async loadFounderIntent(): Promise<FounderIntent> {
    // Would load from tenant config
    return DEFAULT_FOUNDER_INTENT;
  }

  private async loadWeeklyMetrics(): Promise<{
    totalMrr: number;
    mrrChange: number;
    newCustomers: number;
    churned: number;
    founderHoursLogged: number;
  }> {
    // Would calculate from actual metrics
    return {
      totalMrr: 0,
      mrrChange: 0,
      newCustomers: 0,
      churned: 0,
      founderHoursLogged: 0
    };
  }

  private async loadPendingDecisions(): Promise<PendingDecision[]> {
    const decisions = await this.db.pendingDecision?.findMany?.({
      where: {
        tenantId: this.tenantId,
        state: 'PENDING'
      }
    });

    return (decisions || []).map(d => ({
      id: d.id,
      tenantId: d.tenantId,
      decisionType: d.decisionType,
      context: d.context,
      options: d.options as string[],
      recommendation: d.recommendation,
      deadline: d.deadline || undefined,
      state: d.state as 'PENDING' | 'APPROVED' | 'REJECTED',
      decision: d.decision || undefined,
      decidedAt: d.decidedAt || undefined
    }));
  }

  private async createPendingDecision(decision: Omit<PendingDecision, 'id' | 'tenantId' | 'state'>): Promise<void> {
    await this.db.pendingDecision?.create?.({
      data: {
        tenantId: this.tenantId,
        ...decision,
        state: 'PENDING'
      }
    });
  }

  // ============ SCHEDULING ============

  /**
   * Run all scheduled agents based on their schedules
   */
  async runScheduledAgents(): Promise<void> {
    const now = new Date();
    const hour = now.getHours();
    const dayOfWeek = now.getDay();

    // Signal Scanner - every 6 hours
    if (hour % 6 === 0) {
      console.log('[Orchestrator] Running Signal Scanner...');
      await this.runSignalScanner();
    }

    // Discovery Director - daily at 9am
    if (hour === 9) {
      console.log('[Orchestrator] Running Discovery Director...');
      await this.runDiscoveryDirector();
    }

    // Validation Controller - daily at 10am
    if (hour === 10) {
      console.log('[Orchestrator] Running Validation Controller...');
      await this.runValidationController();
    }

    // Portfolio Strategist - weekly on Monday at 9am
    if (dayOfWeek === 1 && hour === 9) {
      console.log('[Orchestrator] Running Portfolio Strategist...');
      await this.runPortfolioStrategist();
    }
  }
}

// ============ FACTORY ============

let orchestratorInstance: FounderOSOrchestrator | null = null;

export function getOrchestrator(
  db: PrismaClient,
  tenantId: string
): FounderOSOrchestrator {
  if (!orchestratorInstance) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required');
    }
    orchestratorInstance = new FounderOSOrchestrator(apiKey, db, tenantId);
  }
  return orchestratorInstance;
}

export function resetOrchestrator(): void {
  orchestratorInstance = null;
}
