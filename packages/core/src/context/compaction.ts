/**
 * Smart Context Compaction (Phase 3.2)
 * Intelligently compacts conversation history while preserving important context.
 */

import type { CanonicalMessage } from "../llm/types";

export interface CompactedContext {
  /** Project info that never gets removed */
  pinnedFacts: string[];
  /** Summarized history of what was done */
  workLog: string;
  /** Things still to do */
  openTasks: string[];
  /** Last N messages (full detail) */
  recentMessages: CanonicalMessage[];
}

export interface CompactionOptions {
  /** Number of recent messages to keep in full */
  keepRecentCount?: number;
  /** Maximum characters for summarized work log */
  maxWorkLogChars?: number;
}

const DEFAULT_RECENT_COUNT = 6;
const DEFAULT_MAX_WORK_LOG = 2000;

/**
 * Extract key facts from the system prompt (pinned facts).
 */
function extractPinnedFacts(systemPrompt: string): string[] {
  const facts: string[] = [];

  // Extract key sections that should always be preserved
  const patterns = [
    /Package Manager:\s*(\S+)/i,
    /Primary Language:\s*(\S+)/i,
    /Typecheck:\s*`([^`]+)`/i,
    /Test:\s*`([^`]+)`/i,
    /Lint:\s*`([^`]+)`/i,
  ];

  for (const pattern of patterns) {
    const match = systemPrompt.match(pattern);
    if (match) {
      facts.push(match[0]);
    }
  }

  return facts;
}

/**
 * Extract a summary of tool actions from messages.
 */
function summarizeToolActions(messages: CanonicalMessage[]): string {
  const actions: string[] = [];

  for (const msg of messages) {
    if (msg.role === "assistant" && msg.toolCalls) {
      for (const tc of msg.toolCalls) {
        // Summarize key actions
        if (tc.name === "edit" && tc.args) {
          const path = tc.args.path as string;
          actions.push(`Edited: ${path}`);
        } else if (tc.name === "bash" && tc.args) {
          const cmd = (tc.args.command as string)?.slice(0, 50);
          actions.push(`Ran: ${cmd}...`);
        } else if (tc.name === "read" && tc.args) {
          const path = tc.args.path as string;
          actions.push(`Read: ${path}`);
        }
      }
    }
  }

  // Dedupe and limit
  const uniqueActions = [...new Set(actions)];
  return uniqueActions.slice(-20).join("\n");
}

/**
 * Extract open tasks from conversation.
 */
function extractOpenTasks(messages: CanonicalMessage[]): string[] {
  const tasks: string[] = [];

  // Look for task-related patterns in recent assistant messages
  const taskPatterns = [
    /TODO:\s*(.+)/gi,
    /Need to:\s*(.+)/gi,
    /Next:\s*(.+)/gi,
    /Remaining:\s*(.+)/gi,
  ];

  for (const msg of messages.slice(-10)) {
    if (msg.role === "assistant") {
      for (const pattern of taskPatterns) {
        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(msg.content)) !== null) {
          tasks.push(match[1].trim());
        }
      }
    }
  }

  return [...new Set(tasks)].slice(-5);
}

/**
 * Smart compaction that preserves important context.
 */
export function smartCompact(
  messages: CanonicalMessage[],
  options: CompactionOptions = {}
): CompactedContext {
  const keepRecentCount = options.keepRecentCount ?? DEFAULT_RECENT_COUNT;
  const maxWorkLogChars = options.maxWorkLogChars ?? DEFAULT_MAX_WORK_LOG;

  const systemMsg = messages.find((m) => m.role === "system");
  const nonSystemMessages = messages.filter((m) => m.role !== "system");

  // Split into recent and old messages
  const recentMessages = nonSystemMessages.slice(-keepRecentCount);
  const olderMessages = nonSystemMessages.slice(0, -keepRecentCount);

  // Extract pinned facts from system prompt
  const pinnedFacts = systemMsg ? extractPinnedFacts(systemMsg.content) : [];

  // Summarize older messages
  let workLog = summarizeToolActions(olderMessages);
  if (workLog.length > maxWorkLogChars) {
    workLog = workLog.slice(-maxWorkLogChars);
  }

  // Extract open tasks
  const openTasks = extractOpenTasks(messages);

  return {
    pinnedFacts,
    workLog,
    openTasks,
    recentMessages,
  };
}

/**
 * Convert compacted context back to messages for the agent.
 */
export function rebuildFromCompacted(
  systemPrompt: string,
  compacted: CompactedContext
): CanonicalMessage[] {
  const messages: CanonicalMessage[] = [
    { role: "system", content: systemPrompt },
  ];

  // Add summary as a synthetic user message
  let summaryParts: string[] = [];

  if (compacted.pinnedFacts.length > 0) {
    summaryParts.push("## Project Facts\n" + compacted.pinnedFacts.join("\n"));
  }

  if (compacted.workLog) {
    summaryParts.push("## Previous Work\n" + compacted.workLog);
  }

  if (compacted.openTasks.length > 0) {
    summaryParts.push("## Open Tasks\n- " + compacted.openTasks.join("\n- "));
  }

  if (summaryParts.length > 0) {
    messages.push({
      role: "user",
      content: "[Conversation Summary]\n\n" + summaryParts.join("\n\n"),
    });
    messages.push({
      role: "assistant",
      content: "Got it. I have the context from our previous conversation.",
    });
  }

  // Add recent messages
  messages.push(...compacted.recentMessages);

  return messages;
}
