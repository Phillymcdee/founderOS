/**
 * Founder Agent Module
 *
 * This is the AI-native core of founderOS. Instead of hardcoded workflows,
 * the agent reasons about what to do and uses tools to accomplish goals.
 *
 * Key exports:
 * - runFounderAgent: Main entry point for running the agent
 * - askAgent: Quick helper for simple queries
 * - tools: All available tools the agent can use
 *
 * Architecture:
 * - runtime.ts: Core execution loop
 * - tools/: Tool definitions and executors
 * - memory/: Context building and pattern storage
 * - prompts/: System prompts and goal templates
 */

export { runFounderAgent, askAgent } from './runtime';
export type { AgentRunOptions, AgentResult, AgentAction } from './runtime';
export { tools, executeTool, listTools, getTool } from './tools';
export { buildContext } from './memory/context';
export { buildSystemPrompt, SYSTEM_PROMPT, GOAL_PROMPTS } from './prompts/system';
