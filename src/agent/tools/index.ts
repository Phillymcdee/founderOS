/**
 * Agent Tools Index
 *
 * This module exports all tools available to the agent and provides
 * a unified execution function.
 */

import type { Tool } from '@anthropic-ai/sdk';
import { databaseTools, executeDatabaseTool } from './database';
import { analysisTools, executeAnalysisTool } from './analysis';
import { communicationTools, executeCommunicationTool } from './communication';
import type { ToolResult } from './types';

// Export all tool definitions
export const tools: Tool[] = [
  ...databaseTools,
  ...analysisTools,
  ...communicationTools
];

// Tool name to category mapping for routing
const databaseToolNames = new Set([
  'query_ideas',
  'query_signals',
  'query_experiments',
  'query_metrics',
  'query_archetypes',
  'save_idea',
  'save_experiment',
  'log_event'
]);

const analysisToolNames = new Set([
  'evaluate_idea',
  'compare_ideas',
  'find_similar_ideas',
  'analyze_signal_patterns'
]);

const communicationToolNames = new Set([
  'ask_founder',
  'notify_founder',
  'draft_summary'
]);

/**
 * Execute a tool by name with the given input
 */
export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  tenantId: string
): Promise<ToolResult> {
  // Route to appropriate executor based on tool category
  if (databaseToolNames.has(name)) {
    return executeDatabaseTool(name, input, tenantId);
  }

  if (analysisToolNames.has(name)) {
    return executeAnalysisTool(name, input, tenantId);
  }

  if (communicationToolNames.has(name)) {
    return executeCommunicationTool(name, input, tenantId);
  }

  return {
    success: false,
    error: `Unknown tool: ${name}. Available tools: ${tools.map((t) => t.name).join(', ')}`
  };
}

/**
 * Get tool definition by name
 */
export function getTool(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}

/**
 * List all available tool names
 */
export function listTools(): string[] {
  return tools.map((t) => t.name);
}

// Re-export types
export * from './types';
