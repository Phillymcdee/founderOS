/**
 * Type definitions for agent tools
 */

import type Anthropic from '@anthropic-ai/sdk';

export type Tool = Anthropic.Tool;

export type ToolResult = {
  success: boolean;
  data?: unknown;
  error?: string;
};

export type ToolExecutor = (
  input: Record<string, unknown>,
  tenantId: string
) => Promise<ToolResult>;

export interface ToolDefinition {
  tool: Tool;
  execute: ToolExecutor;
}

/**
 * Standard result types for tools
 */
export interface IdeaEvaluation {
  ideaId?: string;
  title: string;
  scores: {
    marketFit: number;       // 1-3
    agentLeverage: number;   // 1-3
    founderFit: number;      // 1-3
    dataAccess: number;      // 1-3
    competitiveRisk: number; // 1-3 (lower is better)
    total: number;           // sum
  };
  passesHardFilters: boolean;
  filterResults: {
    arpu: boolean;
    regulation: boolean;
    agentFit: boolean;
    founderFit: boolean;
  };
  risks: string[];
  opportunities: string[];
  recommendation: 'pursue' | 'experiment' | 'pivot' | 'kill';
  reasoning: string;
  similarIdeas?: { id: string; title: string; similarity: string }[];
}

export interface ExperimentDesign {
  type: 'SIGNAL' | 'WORKFLOW' | 'AGENT_OWNERSHIP';
  name: string;
  description: string;
  hypothesis: string;
  steps: string[];
  successCriteria: string[];
  failureCriteria: string[];
  estimatedCost: string;
  estimatedTime: string;
  reasoning: string;
}

export interface ExperimentInterpretation {
  verdict: 'PASSED' | 'FAILED' | 'INCONCLUSIVE';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reasoning: string;
  keyInsights: string[];
  nextSteps: string[];
  shouldUpdateIdeaState: boolean;
  suggestedState?: 'EXPERIMENTING' | 'VALIDATED' | 'KILLED';
}

export interface SignalCluster {
  theme: string;
  description: string;
  signalCount: number;
  signals: { id: string; content: string; source: string }[];
  potentialIdea?: {
    title: string;
    description: string;
    icp: string;
  };
  strength: 'strong' | 'moderate' | 'weak';
}

export interface MarketAnalysis {
  market: string;
  size: string;
  competitors: { name: string; positioning: string; weakness: string }[];
  trends: string[];
  risks: string[];
  opportunities: string[];
  founderFitAssessment: string;
  recommendation: string;
}
