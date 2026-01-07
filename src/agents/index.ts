/**
 * FounderOS Agent System
 *
 * A multi-tier agent architecture for autonomous business idea
 * validation and portfolio management.
 *
 * Architecture:
 * - L5: Meta-level orchestrator agents (Portfolio Strategist, Discovery Director, Validation Controller)
 * - L2: Workflow agents (Market Researcher, Demand Tester)
 * - L1: Specialist agents (Signal Scanner, Response Analyzer)
 *
 * All agents are powered by Claude and use file-based memory for
 * long-running state persistence.
 */

// Types
export * from './types';

// L5 Agents
export {
  PortfolioStrategistConfig,
  buildPortfolioStrategistPrompt,
  parseStrategyMemo,
  type StrategyMemo
} from './l5/portfolioStrategist';

export {
  DiscoveryDirectorConfig,
  buildDiscoveryDirectorPrompt,
  calculateClusterStrength,
  isValidClusterTheme,
  type ClusteringResult
} from './l5/discoveryDirector';

export {
  ValidationControllerConfig,
  buildValidationControllerPrompt,
  hasEnoughData,
  calculatePrimaryMetric,
  getNextExperimentType,
  meetsValidationCriteria,
  type ExperimentVerdict,
  type IdeaStateChange
} from './l5/validationController';

// L2 Agents
export {
  MarketResearcherConfig,
  buildMarketResearcherPrompt,
  parseResearchReport,
  validateResearchReport,
  estimateArpu,
  calculateAgentFitScore
} from './l2/marketResearcher';

export {
  DemandTesterConfig,
  buildLandingPagePrompt,
  buildColdOutreachPrompt,
  buildWorkflowTestPrompt,
  generateLandingPageCopy,
  generateProspectCriteria,
  generateEmailSequence,
  classifyEmailResponse,
  type ResponseSentiment
} from './l2/demandTester';

// L1 Agents
export {
  SignalScannerConfig,
  buildSignalScannerPrompt,
  DEFAULT_SOURCE_CONFIGS,
  scoreSignal,
  extractPainPoint,
  isDuplicateSignal,
  type SourceConfig,
  type SignalScore
} from './l1/signalScanner';

// Orchestrator
export {
  FounderOSOrchestrator,
  getOrchestrator,
  resetOrchestrator
} from './orchestrator';
