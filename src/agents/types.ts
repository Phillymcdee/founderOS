/**
 * Core types for the FounderOS Agent System
 * Built on Claude Agent SDK patterns
 */

import { z } from 'zod';

// ============ AGENT CONFIGURATION ============

export const AgentConfigSchema = z.object({
  name: z.string(),
  description: z.string(),
  systemPrompt: z.string(),
  tools: z.array(z.string()),
  schedule: z.enum(['continuous', 'hourly', 'daily', 'weekly']).optional(),
  maxConcurrent: z.number().default(1),
  approvalRequired: z.boolean().default(false),
  budgetPerRun: z.number().optional(),
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

// ============ AGENT TIERS ============

export type AgentTier = 'L1' | 'L2' | 'L5';

export interface AgentDefinition {
  tier: AgentTier;
  config: AgentConfig;
}

// ============ TOOL DEFINITIONS ============

export interface ToolInput {
  [key: string]: unknown;
}

export interface ToolOutput {
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodType<unknown>;
  handler: (input: ToolInput) => Promise<ToolOutput>;
}

// ============ AGENT EXECUTION ============

export interface AgentSession {
  id: string;
  tenantId: string;
  agentType: string;
  state: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'AWAITING_APPROVAL';
  startedAt: Date;
  completedAt?: Date;
  inputTokens: number;
  outputTokens: number;
  progressFile: string;
}

export interface AgentResult {
  sessionId: string;
  success: boolean;
  output?: string;
  artifacts?: Record<string, unknown>;
  decisions?: PendingDecision[];
  error?: string;
}

// ============ MEMORY SYSTEM ============

export interface AgentMemory {
  agentType: string;
  sessionId: string;
  progress: string;
  completedSteps: string[];
  nextSteps: string[];
  artifacts: Record<string, unknown>;
  errors: string[];
  lastUpdated: Date;
}

export interface IdeaMemory {
  ideaId: string;
  research?: ResearchReport;
  experiments: ExperimentRecord[];
  progress: string;
  lastUpdated: Date;
}

// ============ SIGNAL TYPES ============

export const SignalSourceSchema = z.enum([
  'reddit',
  'twitter',
  'linkedin_jobs',
  'g2_reviews',
  'capterra',
  'hacker_news',
  'product_hunt',
  'manual'
]);

export type SignalSource = z.infer<typeof SignalSourceSchema>;

export interface Signal {
  id: string;
  tenantId: string;
  source: SignalSource;
  sourceUrl?: string;
  rawContent: string;
  extractedPain?: string;
  score: number; // 1-5
  clusterId?: string;
  processedAt?: Date;
  createdAt: Date;
}

export interface SignalCluster {
  id: string;
  tenantId: string;
  theme: string;
  signalCount: number;
  avgScore: number;
  state: 'NEW' | 'RESEARCHING' | 'RESEARCHED' | 'ARCHIVED';
}

// ============ RESEARCH TYPES ============

export interface ResearchReport {
  clusterId: string;
  problemDefinition: string;
  existingSolutions: CompetitorAnalysis[];
  gaps: string[];
  targetIcp: IcpProfile;
  estimatedArpu: number;
  agentFitScore: number; // 1-3
  recommendation: 'PURSUE' | 'PARK' | 'KILL';
  reasoning: string;
  createdAt: Date;
}

export interface CompetitorAnalysis {
  name: string;
  url: string;
  pricing: string;
  positioning: string;
  strengths: string[];
  weaknesses: string[];
  reviews?: ReviewSummary;
}

export interface ReviewSummary {
  avgRating: number;
  totalReviews: number;
  topComplaints: string[];
  topPraises: string[];
}

export interface IcpProfile {
  title: string;
  companySize: string;
  industry: string[];
  painPoints: string[];
  currentSolutions: string[];
  budget: string;
  reachability: 'HIGH' | 'MEDIUM' | 'LOW';
}

// ============ EXPERIMENT TYPES ============

export const ExperimentTypeSchema = z.enum([
  'LANDING_PAGE',
  'COLD_OUTREACH',
  'WORKFLOW',
  'AGENT'
]);

export type ExperimentType = z.infer<typeof ExperimentTypeSchema>;

export const ExperimentStateSchema = z.enum([
  'DESIGNED',
  'RUNNING',
  'COMPLETED',
  'ANALYZED'
]);

export type ExperimentState = z.infer<typeof ExperimentStateSchema>;

export interface ExperimentDesign {
  ideaId: string;
  type: ExperimentType;
  hypothesis: string;
  successCriteria: SuccessCriteria;
  budget: number;
  estimatedDuration: string;
}

export interface SuccessCriteria {
  metric: string;
  threshold: number;
  minSampleSize: number;
}

export interface ExperimentRecord {
  id: string;
  ideaId: string;
  type: ExperimentType;
  state: ExperimentState;
  hypothesis: string;
  successCriteria: SuccessCriteria;
  budget: number;
  results: ExperimentResult[];
  verdict?: 'PASSED' | 'FAILED' | 'INCONCLUSIVE';
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  analysis?: string;
  startedAt?: Date;
  completedAt?: Date;
}

export interface ExperimentResult {
  metric: string;
  value: number;
  context?: Record<string, unknown>;
  recordedAt: Date;
}

// ============ LANDING PAGE TYPES ============

export interface LandingPageConfig {
  ideaId: string;
  headline: string;
  subheadline: string;
  painPoints: string[];
  ctaText: string;
  collectEmail: boolean;
}

export interface LandingPageMetrics {
  visitors: number;
  signups: number;
  signupRate: number;
}

// ============ OUTREACH TYPES ============

export interface ProspectCriteria {
  jobTitles: string[];
  companySize: string;
  industries: string[];
  technologies?: string[];
  location?: string;
}

export interface Prospect {
  email: string;
  name: string;
  title: string;
  company: string;
  linkedinUrl?: string;
}

export interface EmailSequence {
  emails: EmailTemplate[];
  dailyLimit: number;
}

export interface EmailTemplate {
  subject: string;
  body: string;
  delayDays: number;
}

export interface OutreachMetrics {
  sent: number;
  opened: number;
  replied: number;
  positiveReplies: number;
  positiveReplyRate: number;
}

// ============ DECISION TYPES ============

export interface PendingDecision {
  id: string;
  tenantId: string;
  decisionType: string;
  context: string;
  options: string[];
  recommendation: string;
  deadline?: Date;
  state: 'PENDING' | 'APPROVED' | 'REJECTED';
  decision?: string;
  decidedAt?: Date;
}

// ============ IDEA TYPES ============

export const IdeaStateSchema = z.enum([
  'RESEARCHING',
  'TESTING',
  'VALIDATED',
  'KILLED',
  'PARKED'
]);

export type IdeaState = z.infer<typeof IdeaStateSchema>;

export interface Idea {
  id: string;
  tenantId: string;
  problemStatement: string;
  targetIcp: string;
  icpDetails: IcpProfile;
  researchTaskId?: string;
  competitorAnalysis?: CompetitorAnalysis[];
  marketSize?: string;
  estimatedArpu?: number;
  agentFitScore?: number;
  state: IdeaState;
  experiments: ExperimentRecord[];
  productId?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============ INTENT TYPES ============

export interface FounderIntent {
  portfolio: {
    targetAnnualProfit: number;
    maxProducts: number;
    maxWeeklyHours: number;
    riskAppetite: 'conservative' | 'balanced' | 'aggressive';
  };
  discovery: {
    targetMarkets: string[];
    excludedDomains: string[];
    minArpu: number;
    minAgentFit: number;
    signalSources: SignalSource[];
  };
  validation: {
    experimentBudget: {
      perExperiment: number;
      monthlyTotal: number;
    };
    successThresholds: {
      landingPageSignupRate: number;
      coldOutreachPositiveRate: number;
      workflowValuePerCustomer: number;
    };
    autoKillRules: Array<{
      metric: string;
      threshold: number;
      minSampleSize: number;
    }>;
  };
  autonomy: {
    autoApprove: string[];
    requireApproval: string[];
  };
}

// ============ PORTFOLIO TYPES ============

export interface PortfolioState {
  products: ProductSummary[];
  totalMrr: number;
  totalCustomers: number;
  avgChurnRate: number;
  ideasInPipeline: number;
  experimentsRunning: number;
}

export interface ProductSummary {
  id: string;
  name: string;
  mrr: number;
  customers: number;
  churnRate: number;
  agentOwnership: number; // percentage
  weeklyFounderHours: number;
  state: 'BUILDING' | 'GROWING' | 'STABLE' | 'DECLINING';
}

// ============ EVENT TYPES ============

export type AgentEventType =
  | 'SIGNAL_DISCOVERED'
  | 'SIGNAL_CLUSTERED'
  | 'RESEARCH_STARTED'
  | 'RESEARCH_COMPLETED'
  | 'IDEA_CREATED'
  | 'EXPERIMENT_DESIGNED'
  | 'EXPERIMENT_STARTED'
  | 'EXPERIMENT_COMPLETED'
  | 'IDEA_VALIDATED'
  | 'IDEA_KILLED'
  | 'DECISION_REQUESTED'
  | 'DECISION_MADE'
  | 'AGENT_SESSION_STARTED'
  | 'AGENT_SESSION_COMPLETED';

export interface AgentEvent {
  id: string;
  tenantId: string;
  type: AgentEventType;
  payload: Record<string, unknown>;
  agentSessionId?: string;
  primaryEntityId?: string;
  createdAt: Date;
}
