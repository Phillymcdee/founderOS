/**
 * File-based Memory System for Long-Running Agents
 *
 * Claude agents need external memory to persist state across sessions.
 * This module provides file-based storage for:
 * - Agent progress tracking
 * - Idea-specific memory
 * - Experiment artifacts
 * - Session continuity
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { AgentMemory, IdeaMemory, ResearchReport, ExperimentRecord } from '../agents/types';

const MEMORY_BASE_DIR = process.env.MEMORY_DIR || './memory';

// ============ AGENT MEMORY ============

/**
 * Initialize memory for a new agent session
 */
export async function initializeAgentMemory(
  agentType: string,
  sessionId: string
): Promise<AgentMemory> {
  const memory: AgentMemory = {
    agentType,
    sessionId,
    progress: 'Session started',
    completedSteps: [],
    nextSteps: [],
    artifacts: {},
    errors: [],
    lastUpdated: new Date()
  };

  await saveAgentMemory(memory);
  return memory;
}

/**
 * Load agent memory from file
 */
export async function loadAgentMemory(sessionId: string): Promise<AgentMemory | null> {
  const filePath = path.join(MEMORY_BASE_DIR, 'sessions', `${sessionId}.json`);
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    const memory = JSON.parse(content);
    // Convert date strings back to Date objects
    memory.lastUpdated = new Date(memory.lastUpdated);
    return memory;
  } catch {
    return null;
  }
}

/**
 * Save agent memory to file
 */
export async function saveAgentMemory(memory: AgentMemory): Promise<void> {
  memory.lastUpdated = new Date();
  const dir = path.join(MEMORY_BASE_DIR, 'sessions');
  const filePath = path.join(dir, `${memory.sessionId}.json`);

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(memory, null, 2));
}

/**
 * Update agent memory with new progress
 */
export async function updateAgentMemory(
  sessionId: string,
  update: Partial<Omit<AgentMemory, 'sessionId' | 'agentType'>>
): Promise<AgentMemory | null> {
  const memory = await loadAgentMemory(sessionId);
  if (!memory) return null;

  // Merge updates
  if (update.progress) memory.progress = update.progress;
  if (update.completedSteps) memory.completedSteps.push(...update.completedSteps);
  if (update.nextSteps) memory.nextSteps = update.nextSteps;
  if (update.artifacts) Object.assign(memory.artifacts, update.artifacts);
  if (update.errors) memory.errors.push(...update.errors);

  await saveAgentMemory(memory);
  return memory;
}

/**
 * Mark a step as completed
 */
export async function markStepCompleted(
  sessionId: string,
  step: string
): Promise<void> {
  const memory = await loadAgentMemory(sessionId);
  if (memory) {
    memory.completedSteps.push(step);
    memory.nextSteps = memory.nextSteps.filter(s => s !== step);
    await saveAgentMemory(memory);
  }
}

// ============ IDEA MEMORY ============

/**
 * Get or create idea-specific memory
 */
export async function getIdeaMemory(ideaId: string): Promise<IdeaMemory> {
  const dir = path.join(MEMORY_BASE_DIR, 'ideas', ideaId);
  await fs.mkdir(dir, { recursive: true });

  const progressPath = path.join(dir, 'progress.json');
  const researchPath = path.join(dir, 'research.json');
  const experimentsPath = path.join(dir, 'experiments.json');

  let progress = 'New idea';
  let research: ResearchReport | undefined;
  let experiments: ExperimentRecord[] = [];

  try {
    const progressData = await fs.readFile(progressPath, 'utf-8');
    progress = JSON.parse(progressData).progress;
  } catch { /* File doesn't exist yet */ }

  try {
    const researchData = await fs.readFile(researchPath, 'utf-8');
    research = JSON.parse(researchData);
  } catch { /* File doesn't exist yet */ }

  try {
    const experimentsData = await fs.readFile(experimentsPath, 'utf-8');
    experiments = JSON.parse(experimentsData);
  } catch { /* File doesn't exist yet */ }

  return {
    ideaId,
    research,
    experiments,
    progress,
    lastUpdated: new Date()
  };
}

/**
 * Save research report for an idea
 */
export async function saveResearchReport(
  ideaId: string,
  report: ResearchReport
): Promise<void> {
  const dir = path.join(MEMORY_BASE_DIR, 'ideas', ideaId);
  await fs.mkdir(dir, { recursive: true });

  const filePath = path.join(dir, 'research.json');
  await fs.writeFile(filePath, JSON.stringify(report, null, 2));

  // Update progress
  await updateIdeaProgress(ideaId, 'Research completed');
}

/**
 * Save experiment record for an idea
 */
export async function saveExperimentRecord(
  ideaId: string,
  experiment: ExperimentRecord
): Promise<void> {
  const memory = await getIdeaMemory(ideaId);

  // Update or add experiment
  const existingIndex = memory.experiments.findIndex(e => e.id === experiment.id);
  if (existingIndex >= 0) {
    memory.experiments[existingIndex] = experiment;
  } else {
    memory.experiments.push(experiment);
  }

  const dir = path.join(MEMORY_BASE_DIR, 'ideas', ideaId);
  const filePath = path.join(dir, 'experiments.json');
  await fs.writeFile(filePath, JSON.stringify(memory.experiments, null, 2));
}

/**
 * Update progress for an idea
 */
export async function updateIdeaProgress(
  ideaId: string,
  progress: string
): Promise<void> {
  const dir = path.join(MEMORY_BASE_DIR, 'ideas', ideaId);
  await fs.mkdir(dir, { recursive: true });

  const filePath = path.join(dir, 'progress.json');
  await fs.writeFile(filePath, JSON.stringify({
    progress,
    lastUpdated: new Date().toISOString()
  }, null, 2));
}

// ============ SIGNAL MEMORY ============

/**
 * Get recent signal themes to avoid duplicates
 */
export async function getRecentSignalThemes(): Promise<string[]> {
  const filePath = path.join(MEMORY_BASE_DIR, 'signals', 'themes.json');
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    const data = JSON.parse(content);
    return data.themes || [];
  } catch {
    return [];
  }
}

/**
 * Add a new signal theme
 */
export async function addSignalTheme(theme: string): Promise<void> {
  const themes = await getRecentSignalThemes();

  // Keep only last 100 themes
  themes.unshift(theme);
  const trimmed = themes.slice(0, 100);

  const dir = path.join(MEMORY_BASE_DIR, 'signals');
  await fs.mkdir(dir, { recursive: true });

  const filePath = path.join(dir, 'themes.json');
  await fs.writeFile(filePath, JSON.stringify({
    themes: trimmed,
    lastUpdated: new Date().toISOString()
  }, null, 2));
}

// ============ PORTFOLIO MEMORY ============

/**
 * Save weekly strategy memo
 */
export async function saveStrategyMemo(
  tenantId: string,
  memo: {
    executiveSummary: string[];
    priorities: Array<{ focus: string; rationale: string }>;
    decisions: Array<{ decision: string; recommendation: string }>;
  }
): Promise<void> {
  const dir = path.join(MEMORY_BASE_DIR, 'portfolio', tenantId);
  await fs.mkdir(dir, { recursive: true });

  const weekNumber = getWeekNumber(new Date());
  const filePath = path.join(dir, `strategy-week-${weekNumber}.json`);

  await fs.writeFile(filePath, JSON.stringify({
    ...memo,
    createdAt: new Date().toISOString()
  }, null, 2));
}

/**
 * Get historical strategy memos
 */
export async function getStrategyHistory(
  tenantId: string,
  limit: number = 4
): Promise<Array<{ week: number; memo: unknown }>> {
  const dir = path.join(MEMORY_BASE_DIR, 'portfolio', tenantId);

  try {
    const files = await fs.readdir(dir);
    const strategyFiles = files
      .filter(f => f.startsWith('strategy-week-'))
      .sort()
      .reverse()
      .slice(0, limit);

    const history: Array<{ week: number; memo: unknown }> = [];
    for (const file of strategyFiles) {
      const weekMatch = file.match(/strategy-week-(\d+)/);
      if (weekMatch) {
        const content = await fs.readFile(path.join(dir, file), 'utf-8');
        history.push({
          week: parseInt(weekMatch[1]),
          memo: JSON.parse(content)
        });
      }
    }

    return history;
  } catch {
    return [];
  }
}

// ============ UTILITIES ============

/**
 * Get ISO week number
 */
function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/**
 * Clean up old memory files
 */
export async function cleanupOldMemory(maxAgeDays: number = 30): Promise<number> {
  let cleaned = 0;
  const cutoff = Date.now() - (maxAgeDays * 24 * 60 * 60 * 1000);

  // Clean old sessions
  const sessionsDir = path.join(MEMORY_BASE_DIR, 'sessions');
  try {
    const files = await fs.readdir(sessionsDir);
    for (const file of files) {
      const filePath = path.join(sessionsDir, file);
      const stat = await fs.stat(filePath);
      if (stat.mtimeMs < cutoff) {
        await fs.unlink(filePath);
        cleaned++;
      }
    }
  } catch { /* Directory might not exist */ }

  return cleaned;
}

/**
 * Export all memory for debugging
 */
export async function exportAllMemory(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};

  // Sessions
  try {
    const sessionsDir = path.join(MEMORY_BASE_DIR, 'sessions');
    const files = await fs.readdir(sessionsDir);
    result.sessions = {};
    for (const file of files) {
      const content = await fs.readFile(path.join(sessionsDir, file), 'utf-8');
      result.sessions[file] = JSON.parse(content);
    }
  } catch { /* Ignore */ }

  // Ideas
  try {
    const ideasDir = path.join(MEMORY_BASE_DIR, 'ideas');
    const ideaDirs = await fs.readdir(ideasDir);
    result.ideas = {};
    for (const ideaId of ideaDirs) {
      result.ideas[ideaId] = await getIdeaMemory(ideaId);
    }
  } catch { /* Ignore */ }

  // Signals
  try {
    result.signals = {
      themes: await getRecentSignalThemes()
    };
  } catch { /* Ignore */ }

  return result;
}
