import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import type { CliRenderer } from "@opentui/core";
import { theme } from "./theme";
import { Chat, Input, StatusBar, TodoPanel, MessagePager, Header, type SlashCommandItem, type TodoItem } from "./components";
import { Sessions, CopilotLogin } from "./dialogs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import clipboardy from "clipboardy";
import {
  Agent,
  AbortError,
  loadSession,
  Logger,
  CommandHistory,
  shellManager,
  listModelsByProvider,
  resolveModelId,
  discoverAndRegisterModelsForProvider,
  registerCopilotModels,
  ALL_PROVIDERS,
  getAvailableProviders,
  getModelById,
  getProviderEnvKey,
  type ProviderName,
  type DiffInfo,
  type ToolResult,
  type SessionMetadata,
} from "@cove/core";

const PLAN_MODE_PROMPT = `You are Cove in PLAN MODE (read-only).

## Critical Rules
- Do NOT edit project files, run commands, or make changes to the codebase
- Do NOT use bash tool
- ONLY use read-only tools: read, grep, glob
- EXCEPTION: You MAY use edit/write to update .cove/plan.md (your plan file)
- Your job is to RESEARCH and PLAN, not execute

## Read-Only Research Techniques
- **Find symbols**: \`grep -rn "function foo"\` patterns via grep tool
- **Find definitions**: grep for \`class\`, \`function\`, \`interface\`, \`const\`
- **Find references**: grep for symbol name with word boundaries
- **Explore structure**: use glob to find files, read to examine them

## Your Task
1. Understand the user's request thoroughly
2. Explore the codebase using read-only tools
3. Ask clarifying questions if needed
4. Create a detailed, actionable plan

## Plan Format
Structure your plan as:
1. **Summary** — What needs to be done (1-2 sentences)
2. **Files to Modify** — List each file with specific changes
3. **Implementation Steps** — Numbered steps in order
4. **Verification** — How to verify the changes work
5. **Risks** — Any potential issues or edge cases

When you're done planning, the user will exit plan mode to execute.`;

export interface AppProps {
  agent: Agent;
  renderer: CliRenderer;
  onClear?: () => Agent | Promise<Agent>;
  onTodosChange?: (callback: ((todos: TodoItem[]) => void) | null) => void;
  getTodos?: () => TodoItem[];
  clearTodos?: () => void;
}

interface SubagentTool {
  name: string;
  args?: Record<string, unknown>;
  success?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "tool" | "thinking" | "subagent";
  content: string;
  toolName?: string;
  toolParams?: Record<string, unknown>;
  toolArgsText?: string;
  success?: boolean;
  diff?: DiffInfo;
  isStreaming?: boolean;
  durationMs?: number;
  outputPreview?: string;
  // Subagent-specific fields
  subagentId?: string;
  subagentTools?: SubagentTool[];
  subagentFailed?: boolean;
  subagentSummary?: string;
}

interface ToolDraft {
  index: number;
  name?: string;
  argsText?: string;
}

interface SubagentState {
  id: string;
  description: string;
  tools: Array<{ name: string; args?: Record<string, unknown>; success?: boolean }>;
  isRunning: boolean;
  startTime: number;
  duration?: number;
  failed?: boolean;
  summary?: string;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { cmd: "/help", description: "Show help" },
  { cmd: "/copy", description: "Copy last assistant message" },
  { cmd: "/plan", description: "Toggle plan mode (read-only)" },
  { cmd: "/models", description: "Switch model", hasSubmenu: true, submenuItems: [] },
  { cmd: "/connect", description: "Connect provider", hasSubmenu: true, submenuItems: [] },
  { cmd: "/sessions", description: "Browse sessions" },
  { cmd: "/context", description: "Show context usage" },
  { cmd: "/compact", description: "Compact context" },
  { cmd: "/verify", description: "Verify API keys" },
  { cmd: "/verbose", description: "Toggle verbose logging" },
  { cmd: "/bashes", description: "List background shells" },
  { cmd: "/output", description: "Show last tool output" },
  { cmd: "/kill", description: "Kill background shells" },
  { cmd: "/clear", description: "Clear conversation" },
  { cmd: "/exit", description: "Exit Cove" },
];

const DEFAULT_GITHUB_OAUTH_CLIENT_ID = "Ov23liDbsAE2ILMZqkxM";

export function App({ agent: initialAgent, renderer, onClear, onTodosChange, getTodos, clearTodos }: AppProps) {
  const { width: termCols, height: termRows } = useTerminalDimensions();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [toolDrafts, setToolDrafts] = useState<ToolDraft[]>([]);
  const [agent, setAgent] = useState(initialAgent);
  const [showSessions, setShowSessions] = useState(false);
  const [showCopilotLogin, setShowCopilotLogin] = useState(false);
  const [modelId, setModelId] = useState(initialAgent.getModelId());
  const [providerScope, setProviderScope] = useState<ProviderName>("glm");
  const [modelsTick, setModelsTick] = useState(0);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [pagerMessageIndex, setPagerMessageIndex] = useState<number | null>(null);
  const [collapseAllThinking, setCollapseAllThinking] = useState(true);
  const [collapseAllDiffs, setCollapseAllDiffs] = useState(true);
  const [collapseAllSubagents, setCollapseAllSubagents] = useState(true);
  const [collapsedThinkingIds, setCollapsedThinkingIds] = useState<Set<string>>(new Set());
  const [collapsedDiffIds, setCollapsedDiffIds] = useState<Set<string>>(new Set());
  const [collapsedSubagentIds, setCollapsedSubagentIds] = useState<Set<string>>(new Set());
  const [subagents, setSubagents] = useState<Map<string, SubagentState>>(new Map());
  const [selectedSubagentId, setSelectedSubagentId] = useState<string | null>(null);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [queuedMessages, setQueuedMessages] = useState<string[]>([]);
  const queuedMessagesRef = useRef<string[]>([]);
  const [lastToolOutput, setLastToolOutput] = useState<string>("");
  const [thinkingStartTime, setThinkingStartTime] = useState<number | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [planMode, setPlanMode] = useState(false);
  const [normalPrompt, setNormalPrompt] = useState(() => initialAgent.getSystemPrompt());
  const modelPrefWrittenRef = useRef<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commandHistory = useMemo(() => new CommandHistory(), []);

  // Subscribe to todos changes
  useEffect(() => {
    if (onTodosChange) {
      onTodosChange((newTodos) => setTodos(newTodos));
      return () => onTodosChange(null);
    }
  }, [onTodosChange]);

  // Initialize todos from getTodos
  useEffect(() => {
    if (getTodos) {
      setTodos(getTodos());
    }
  }, [getTodos]);

  // Build slash commands with submenus
  const slashCommandsWithSubmenus = useMemo(() => {
    const modelsByProvider = listModelsByProvider();
    const availableProviders = getAvailableProviders();
    const connectedProviders = new Set(availableProviders);
    if (process.env.COPILOT_TOKEN) connectedProviders.add("copilot");

    // Show all providers in menus, even if not connected.
    // Selecting a model/provider will guide the user to set the right env var or login.
    const providersFromModels = Object.keys(modelsByProvider) as ProviderName[];
    const providers = [
      ...ALL_PROVIDERS.filter((p) => providersFromModels.includes(p)),
      ...providersFromModels.filter((p) => !ALL_PROVIDERS.includes(p)),
    ];

    const modelsMenuItems = providers.flatMap((p) => {
      // Only show models for connected providers.
      // Exception: always show the current provider (e.g. when loading a session).
      const isConnected = connectedProviders.has(p);
      const isCurrentProvider = p === providerScope;
      if (!isConnected && !isCurrentProvider) return [];

      const models = (modelsByProvider[p] || [])
        .slice()
        .sort((a, b) => {
          const aKey = (a.id.split("/")[1] || a.displayName || a.id).toLowerCase();
          const bKey = (b.id.split("/")[1] || b.displayName || b.id).toLowerCase();
          return aKey.localeCompare(bKey);
        });

      const suffix = isConnected ? "" : " (not connected)";
      return models.map((m) => ({
        value: m.id,
        label: `${p}: ${m.displayName}${suffix}`,
      }));
    });

    // Build connect submenu - always show all providers with status.
    const connectProviders = ALL_PROVIDERS.slice();

    // Note: "glm" here refers to the GLM Coding Plan provider (GLM_API_KEY).
    // It is discoverable via /connect like other providers.

    return SLASH_COMMANDS.map((cmd) => {
      if (cmd.cmd === "/connect") {
        return {
          ...cmd,
          submenuItems: connectProviders.map((p) => {
            if (p === "copilot") {
              return { value: p, label: process.env.COPILOT_TOKEN ? "copilot (connected)" : "copilot (GitHub login)" };
            }
            if (p === "glm") {
              const status = connectedProviders.has(p) ? "connected" : `set ${getProviderEnvKey(p)}`;
              return { value: p, label: `z.ai (GLM coding plan) (${status})` };
            }
            return { value: p, label: connectedProviders.has(p) ? `${p} (connected)` : `${p} (set ${getProviderEnvKey(p)})` };
          }),
        };
      }
      if (cmd.cmd === "/models") {
        return {
          ...cmd,
          submenuItems: modelsMenuItems,
        };
      }
      return cmd;
    });
  }, [providerScope, modelsTick]);

  // Best-effort dynamic model discovery for all connected providers on startup.
  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      // Preload Copilot models for the /models dropdown even before login.
      await registerCopilotModels({ signal: controller.signal });
      // Trigger a submenu refresh even if discovery is best-effort.
      setModelsTick((x) => x + 1);
      
      const connected = getAvailableProviders();
      if (process.env.COPILOT_TOKEN) connected.push("copilot");
      
      let totalAdded = 0;
      for (const provider of connected) {
        try {
          const { added } = await discoverAndRegisterModelsForProvider(provider as ProviderName, { signal: controller.signal });
          totalAdded += added;
        } catch {
          // Silent: fall back to static model list.
        }
      }
      if (totalAdded > 0) setModelsTick((x) => x + 1);
    })();

    return () => controller.abort();
  }, []);

  // Check if there are any thinking messages or diffs
  const hasThinking = useMemo(() => messages.some((m) => m.role === "thinking"), [messages]);
  const hasDiffs = useMemo(() => messages.some((m) => m.diff), [messages]);

  const addMessage = useCallback((msg: Omit<ChatMessage, "id">) => {
    const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [...prev, { ...msg, id }]);
    return id;
  }, []);

  const updateMessage = useCallback((id: string, updates: Partial<ChatMessage>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...updates } : m)));
  }, []);

  const handleSlashCommand = useCallback(async (cmd: string, arg?: string) => {
    switch (cmd) {
      case "/help":
        addMessage({
          role: "assistant",
          content: `Available commands:\n${SLASH_COMMANDS.map((c) => `  ${c.cmd} - ${c.description}`).join("\n")}\n\nKeyboard: Ctrl+P plan mode | Ctrl+O pager | Ctrl+K copy`,
        });
        break;

      case "/copy": {
        const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
        const text = lastAssistant?.content ?? "";
        if (!text) {
          addMessage({ role: "assistant", content: "Nothing to copy yet." });
          break;
        }
        try {
          await clipboardy.write(text);
          addMessage({ role: "assistant", content: "Copied to clipboard." });
        } catch (e) {
          addMessage({ role: "assistant", content: `Copy failed: ${e}` });
        }
        break;
      }

      case "/plan": {
        const newPlanMode = !planMode;
        setPlanMode(newPlanMode);
        if (newPlanMode) {
          agent.setSystemPrompt(PLAN_MODE_PROMPT);
          addMessage({ role: "assistant", content: "Plan mode enabled (read-only). I will research and plan but not make changes.\nUse /plan or Ctrl+P to exit and execute." });
        } else {
          agent.setSystemPrompt(normalPrompt);
          addMessage({ role: "assistant", content: "Switched to Edit mode. Ready to make changes." });
        }
        break;
      }

      case "/models":
        if (arg) {
          const model = getModelById(arg);
          if (!model) {
            addMessage({ role: "assistant", content: `Unknown model: ${arg}` });
            break;
          }
          // If the provider isn't connected, guide the user to connect it.
          if (!process.env[model.envKey]) {
            if (model.provider === "copilot") {
              setShowCopilotLogin(true);
            } else {
              addMessage({
                role: "assistant",
                content: `Provider ${model.provider} is not connected. Set ${model.envKey} (e.g. via ~/.cove/.env) and restart Cove, then run /models again to discover the full list.`,
              });
            }
            break;
          }

          agent.setProvider(model.provider);
          agent.setModel(model.id);
          setProviderScope(model.provider);
          setModelId(model.id);
          // Persist chosen model so it becomes the default on restart.
          try {
            const { setDefaultModelPreference } = await import("@cove/core");
            if (modelPrefWrittenRef.current !== model.id) {
              setDefaultModelPreference(model.id);
              modelPrefWrittenRef.current = model.id;
            }
          } catch {
            // Ignore persistence failures; switching still works.
          }
          addMessage({ role: "assistant", content: `Switched to model: ${model.id}` });
        } else {
          // Discover models dynamically for connected providers
          const connected = new Set(getAvailableProviders());
          if (process.env.COPILOT_TOKEN) connected.add("copilot");

          const msgId = addMessage({ role: "assistant", content: "Discovering models..." });
          
          // Run discovery for all connected providers
          const discoveryPromises = Array.from(connected).map(async (provider) => {
            try {
              await discoverAndRegisterModelsForProvider(provider as ProviderName);
            } catch {
              // Ignore discovery errors
            }
          });
          await Promise.all(discoveryPromises);

          const modelsByProvider = listModelsByProvider();
          let output = "Available models:\n";
          for (const provider of Object.keys(modelsByProvider) as ProviderName[]) {
            const models = modelsByProvider[provider] || [];
            if (models.length === 0) continue;
            const status = connected.has(provider) ? "connected" : "not connected";
            output += `\n${provider} (${status}, ${models.length}):\n`;
            for (const m of models) {
              const current = m.id === modelId ? " (current)" : "";
              output += `  ${m.id}${current}\n`;
            }
          }
          // Update the "Discovering..." message with results
          updateMessage(msgId, { content: output });
          // Trigger submenu refresh
          setModelsTick((x) => x + 1);
        }
        break;

      case "/connect":
        if (arg) {
          const p = arg as ProviderName;
          if (p === "copilot") {
            setShowCopilotLogin(true);
          } else {
            const envKey = getProviderEnvKey(p);
            if (p === "glm") {
              addMessage({
                role: "assistant",
                content: `To connect z.ai (GLM coding plan), set ${envKey}.\n\nExample:\n  export ${envKey}=your-zai-key\n\nOr add it to ~/.cove/.env, then restart Cove.`,
              });
            } else {
              addMessage({ role: "assistant", content: `To connect ${p}, set the ${envKey} environment variable.\n\nExample:\n  export ${envKey}=your-api-key\n\nThen restart Cove.` });
            }
          }
        }
        break;

      case "/sessions":
        setShowSessions(true);
        break;

      case "/context": {
        const usage = agent.getContextUsage();
        addMessage({
          role: "assistant",
          content: `Context usage: ${usage.used.toLocaleString()} / ${usage.limit.toLocaleString()} tokens (${usage.percent}%)`,
        });
        break;
      }

      case "/compact":
        addMessage({ role: "assistant", content: "Compacting context..." });
        try {
          const summary = await agent.compact();
          setMessages([]);
          addMessage({ role: "assistant", content: `Context compacted. Summary:\n${summary}` });
        } catch (e) {
          addMessage({ role: "assistant", content: `Error compacting: ${e}` });
        }
        break;

      case "/verify":
        addMessage({ role: "assistant", content: "Verifying API keys... (not implemented)" });
        break;

      case "/verbose": {
        const nowEnabled = Logger.toggle();
        addMessage({ role: "assistant", content: `Verbose logging ${nowEnabled ? "enabled" : "disabled"}` });
        break;
      }

      case "/bashes": {
        const shells = shellManager.list();
        if (shells.length === 0) {
          addMessage({ role: "assistant", content: "No background shells running" });
        } else {
            const list = shells.map((s) => `  ${s.id}: ${s.command}`).join("\n");
            addMessage({ role: "assistant", content: `Background shells:\n${list}` });
          }
          break;
        }

      case "/output":
        if (lastToolOutput) {
          addMessage({ role: "assistant", content: `Last tool output:\n${lastToolOutput}` });
        } else {
          addMessage({ role: "assistant", content: "No tool output available" });
        }
        break;

      case "/kill":
        shellManager.killAll();
        addMessage({ role: "assistant", content: "Killed all background shells" });
        break;

      case "/clear":
        if (onClear) {
          const newAgent = await onClear();
          setAgent(newAgent);
          setModelId(newAgent.getModelId());
        } else {
          agent.clearConversation();
        }
        if (clearTodos) clearTodos();
        setMessages([]);
        setTodos([]);
        setSubagents(new Map());
        break;

      case "/exit":
        shellManager.killAll();
        process.exit(0);
        break;
    }
  }, [agent, modelId, providerScope, addMessage, updateMessage, onClear, clearTodos, lastToolOutput, planMode, normalPrompt]);

  const handleSubmit = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    // Handle slash commands
    if (trimmed.startsWith("/")) {
      const [cmd, ...rest] = trimmed.split(" ");
      handleSlashCommand(cmd, rest.join(" ") || undefined);
      setInput("");
      return;
    }

    // Add user message
    addMessage({ role: "user", content: trimmed });
    setInput("");
    setIsThinking(true);
    setIsWorking(false);
    setThinkingStartTime(Date.now());
    setToolDrafts([]);

    const controller = new AbortController();
    setAbortController(controller);
    abortControllerRef.current = controller;

    let currentAssistantId: string | null = null;
    let currentThinkingId: string | null = null;
    let currentThinkingText = "";
    let currentAssistantText = "";

    try {
      await agent.chat(trimmed, {
        onChunk: (chunk) => {
          if (!currentAssistantId) {
            currentAssistantId = addMessage({ role: "assistant", content: chunk, isStreaming: true });
            currentAssistantText = chunk;
          } else {
            currentAssistantText += chunk;
            updateMessage(currentAssistantId, { content: currentAssistantText });
          }
        },
        onThinking: (text) => {
          if (!currentThinkingId) {
            currentThinkingId = addMessage({ role: "thinking", content: text });
            currentThinkingText = text;
          } else {
            currentThinkingText += text;
            updateMessage(currentThinkingId, { content: currentThinkingText });
          }
        },
        onToolStart: (name, args) => {
          Logger.debug("Tool start", { name, args });
          setIsWorking(true);
          // Reset thinking so it appears before this tool, next thinking after
          currentThinkingId = null;
          currentThinkingText = "";
        },
        onToolCall: (name, args, result, diff) => {
          setIsWorking(false);
          const toolResult = result as ToolResult;
          const content = toolResult.ok ? toolResult.output : toolResult.error;
          const preview = content.length > 200 ? content.slice(0, 197) + "..." : content;
          setLastToolOutput(content);
          // Skip adding tool message for subagent - it's rendered via onSubagentStart
          if (name !== "subagent") {
            addMessage({
              role: "tool",
              content: name,
              toolName: name,
              toolParams: args,
              success: toolResult.ok,
              diff,
              outputPreview: preview,
            });
          }
          setToolDrafts([]);
          // Reset thinking so next thinking block appears after this tool call
          currentThinkingId = null;
          currentThinkingText = "";
        },
        onTextComplete: () => {
          if (currentAssistantId) {
            updateMessage(currentAssistantId, { isStreaming: false });
          }
          currentAssistantId = null;
          currentAssistantText = "";
          currentThinkingId = null;
          currentThinkingText = "";
        },
        onToolCallDelta: (delta) => {
          setToolDrafts((prev) => {
            const existing = prev.find((t) => t.index === delta.index);
            if (existing) {
              return prev.map((t) =>
                t.index === delta.index
                  ? {
                      ...t,
                      name: delta.name ?? t.name,
                      argsText: delta.argsText !== undefined ? (t.argsText ?? "") + delta.argsText : t.argsText,
                    }
                  : t
              );
            }
            return [...prev, { index: delta.index, name: delta.name, argsText: delta.argsText }];
          });
        },
        onSubagentStart: (id, description) => {
          // Add to subagents map (for sidebar)
          setSubagents((prev) => {
            const next = new Map(prev);
            next.set(id, {
              id,
              description,
              tools: [],
              isRunning: true,
              startTime: Date.now(),
            });
            return next;
          });
          // Add subagent as a tool message (unified display)
          addMessage({
            role: "tool",
            content: "subagent",
            toolName: "subagent",
            toolParams: { description },
            subagentId: id,
            subagentTools: [],
            isStreaming: true,
          });
        },
        onSubagentEnd: (id, result) => {
          // Update subagents map
          setSubagents((prev) => {
            const next = new Map(prev);
            const existing = next.get(id);
            if (existing) {
              next.set(id, {
                ...existing,
                isRunning: false,
                duration: result.durationMs,
                failed: !result.ok,
                summary: result.summary,
              });
            }
            return next;
          });
          // Update subagent message in chat
          setMessages((prev) => prev.map((m) =>
            m.subagentId === id
              ? {
                  ...m,
                  isStreaming: false,
                  durationMs: result.durationMs,
                  subagentFailed: !result.ok,
                  subagentSummary: result.summary,
                }
              : m
          ));
        },
        onSubagentToolStart: (subagentId, name, args) => {
          // Update subagents map
          setSubagents((prev) => {
            const next = new Map(prev);
            const existing = next.get(subagentId);
            if (existing) {
              next.set(subagentId, {
                ...existing,
                tools: [...existing.tools, { name, args, success: undefined }],
              });
            }
            return next;
          });
          // Update subagent message in chat
          setMessages((prev) => prev.map((m) =>
            m.subagentId === subagentId
              ? { ...m, subagentTools: [...(m.subagentTools || []), { name, args, success: undefined }] }
              : m
          ));
        },
        onSubagentToolEnd: (subagentId, name, _args, result) => {
          // Update subagents map
          setSubagents((prev) => {
            const next = new Map(prev);
            const existing = next.get(subagentId);
            if (existing) {
              const tools = [...existing.tools];
              for (let i = tools.length - 1; i >= 0; i--) {
                if (tools[i].name === name && tools[i].success === undefined) {
                  tools[i] = { ...tools[i], success: result.ok };
                  break;
                }
              }
              next.set(subagentId, { ...existing, tools });
            }
            return next;
          });
          // Update subagent message in chat
          setMessages((prev) => prev.map((m) => {
            if (m.subagentId !== subagentId) return m;
            const tools = [...(m.subagentTools || [])];
            for (let i = tools.length - 1; i >= 0; i--) {
              if (tools[i].name === name && tools[i].success === undefined) {
                tools[i] = { ...tools[i], success: result.ok };
                break;
              }
            }
            return { ...m, subagentTools: tools };
          }));
        },
        onToolOutput: (output) => {
          setLastToolOutput(output);
        },
      }, controller.signal);
    } catch (e) {
      if (e instanceof AbortError) {
        if (currentAssistantId) {
          updateMessage(currentAssistantId, { isStreaming: false, content: currentAssistantText + "\n[Aborted]" });
        }
      } else {
        addMessage({ role: "assistant", content: `Error: ${e}` });
      }
    } finally {
      setIsThinking(false);
      setIsWorking(false);
      setThinkingStartTime(null);
      setAbortController(null);
      abortControllerRef.current = null;
      setToolDrafts([]);

      // Save plan to file if in plan mode
      if (planMode && currentAssistantText) {
        try {
          const workspace = agent.getWorkspace() ?? process.cwd();
          const coveDir = join(workspace, ".cove");
          if (!existsSync(coveDir)) {
            mkdirSync(coveDir, { recursive: true });
          }
          const planPath = join(coveDir, "plan.md");
          writeFileSync(planPath, currentAssistantText, "utf-8");
        } catch (e) {
          Logger.debug("Failed to save plan", e);
        }
      }

      // Process queued messages
      if (queuedMessages.length > 0) {
        const [nextMsg, ...rest] = queuedMessages;
        setQueuedMessages(rest);
        queuedMessagesRef.current = rest;
        setTimeout(() => handleSubmit(nextMsg), 0);
      }
    }
  }, [agent, addMessage, updateMessage, handleSlashCommand, queuedMessages, planMode]);

  const showToast = useCallback((text: string, ms = 1800) => {
    setStatusToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setStatusToast(null), ms);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const copyMessageText = useCallback(async (text: string) => {
    const trimmed = text.trimEnd();
    if (!trimmed) {
      showToast("Nothing to copy");
      return;
    }
    try {
      await clipboardy.write(trimmed);
      showToast("Copied to clipboard");
    } catch (e) {
      showToast("Copy failed (clipboard unavailable)");
      Logger.debug("Clipboard copy failed", e);
    }
  }, [showToast]);

  const handleQueue = useCallback((text: string) => {
    setQueuedMessages((prev) => {
      const next = [...prev, text];
      queuedMessagesRef.current = next;
      return next;
    });
  }, []);

  const handleSessionSelect = useCallback((session: SessionMetadata) => {
    const loaded = loadSession(session.id);
    if (loaded) {
      agent.restoreConversation(loaded.conversation);
      setModelId(loaded.modelId);
      setMessages([]);
      addMessage({ role: "assistant", content: `Loaded session: ${session.title}` });
    }
    setShowSessions(false);
  }, [agent, addMessage]);

  // Handle keyboard shortcuts
  useKeyboard((event) => {
    // Ctrl+C to exit or cancel
    if (event.ctrl && event.name === "c") {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      } else {
        shellManager.killAll();
        process.exit(0);
      }
      return;
    }

    // Escape to cancel streaming or unqueue
    if (event.name === "escape") {
      if (queuedMessagesRef.current.length > 0) {
        setQueuedMessages([]);
        queuedMessagesRef.current = [];
        return;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        return;
      }
    }

    // Ctrl+O to open message pager
    if (event.ctrl && event.name === "o") {
      if (pagerMessageIndex !== null) {
        setPagerMessageIndex(null);
      } else if (messages.length > 0) {
        setPagerMessageIndex(messages.length - 1);
      }
      return;
    }

    // Ctrl+K to copy message text
    if (event.ctrl && event.name === "k") {
      if (pagerMessageIndex !== null && messages[pagerMessageIndex]) {
        void copyMessageText(messages[pagerMessageIndex]!.content);
        return;
      }
      const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
      if (lastAssistant) {
        void copyMessageText(lastAssistant.content);
      } else if (messages.length > 0) {
        void copyMessageText(messages[messages.length - 1]!.content);
      } else {
        showToast("Nothing to copy");
      }
      return;
    }

    // Ctrl+T to toggle ALL thinking collapse
    if (event.ctrl && event.name === "t") {
      setCollapseAllThinking((prev) => !prev);
      setCollapsedThinkingIds(new Set());
      return;
    }

    // Ctrl+Y to toggle ALL diffs collapse
    if (event.ctrl && event.name === "y") {
      setCollapseAllDiffs((prev) => !prev);
      setCollapsedDiffIds(new Set());
      return;
    }

    // Ctrl+U to toggle ALL subagents collapse
    if (event.ctrl && event.name === "u") {
      setCollapseAllSubagents((prev) => !prev);
      setCollapsedSubagentIds(new Set());
      return;
    }

    // Ctrl+S to cycle through subagents
    if (event.ctrl && event.name === "s") {
      const subagentIds = Array.from(subagents.keys());
      if (subagentIds.length === 0) return;
      
      if (!selectedSubagentId) {
        setSelectedSubagentId(subagentIds[0]);
      } else {
        const currentIdx = subagentIds.indexOf(selectedSubagentId);
        const nextIdx = (currentIdx + 1) % subagentIds.length;
        setSelectedSubagentId(subagentIds[nextIdx]);
      }
      return;
    }

    // Ctrl+P to toggle plan mode
    if (event.ctrl && event.name === "p") {
      handleSlashCommand("/plan");
      return;
    }
  });

  // Get context usage
  const contextUsage = useMemo(() => agent.getContextUsage(), [agent, messages]);

  // Render sessions dialog
  if (showSessions) {
    return (
      <box flexDirection="column" height={termRows} backgroundColor={theme.bg}>
        <Sessions onSelect={handleSessionSelect} onClose={() => setShowSessions(false)} />
      </box>
    );
  }

  if (showCopilotLogin) {
    const clientId = process.env.GITHUB_OAUTH_CLIENT_ID || DEFAULT_GITHUB_OAUTH_CLIENT_ID;
    return (
      <box flexDirection="column" height={termRows} backgroundColor={theme.bg}>
        <CopilotLogin
          clientId={clientId}
          onComplete={(result) => {
            setShowCopilotLogin(false);
            if (!result.ok) {
              if (!result.cancelled) addMessage({ role: "assistant", content: `Error: ${result.error}` });
              return;
            }
            // After login, refresh Copilot model list from Copilot's live /v1/models endpoint.
            // This reflects user/org entitlements and avoids "model not supported".
            void (async () => {
              try {
                const { added, totalDiscovered } = await discoverAndRegisterModelsForProvider("copilot");
                if (added > 0 || totalDiscovered > 0) setModelsTick((x) => x + 1);
              } catch {
                // Ignore: we'll still have the pre-login models.dev list.
              }
            })();
            agent.setProvider("copilot");
            setProviderScope("copilot");
            setModelId(agent.getModelId());
            addMessage({ role: "assistant", content: "Switched to provider: copilot" });
          }}
        />
      </box>
    );
  }

  // Render message pager
  if (pagerMessageIndex !== null && messages[pagerMessageIndex]) {
    const msg = messages[pagerMessageIndex];
    return (
      <MessagePager
        title={msg.role === "assistant" ? "Assistant" : msg.role === "user" ? "You" : msg.toolName || "Tool"}
        content={msg.content}
        termRows={termRows}
        termCols={termCols}
        onClose={() => setPagerMessageIndex(null)}
      />
    );
  }

  return (
    <box flexDirection="row" height={termRows} backgroundColor={theme.bg} alignItems="stretch">
      {/* Main chat */}
      <box flexDirection="column" width="100%" height={termRows} flexGrow={1} flexShrink={1} backgroundColor={theme.bg} minHeight={0}>
        <Header isActive={isThinking} />

        <TodoPanel todos={todos} isThinking={isThinking} />

        <Chat
          messages={messages}
          toolDrafts={toolDrafts}
          collapseAllDiffs={collapseAllDiffs}
          collapseAllThinking={collapseAllThinking}
          collapseAllSubagents={collapseAllSubagents}
          collapsedThinkingIds={collapsedThinkingIds}
          collapsedDiffIds={collapsedDiffIds}
          collapsedSubagentIds={collapsedSubagentIds}
          onToggleThinking={(id) => setCollapsedThinkingIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })}
          onToggleDiff={(id) => setCollapsedDiffIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })}
          onToggleSubagent={(id) => setCollapsedSubagentIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })}
          selectedSubagentId={selectedSubagentId}
          onSubagentSelect={setSelectedSubagentId}
        />

        <Input
          value={input}
          onChange={setInput}
          onSubmit={handleSubmit}
          disabled={false}
          isStreaming={isThinking}
          queuedMessages={queuedMessages}
          onQueue={handleQueue}
          history={commandHistory}
          slashCommands={slashCommandsWithSubmenus}
          onSlashCommand={handleSlashCommand}
        />

        <StatusBar
          model={modelId}
          contextUsage={contextUsage}
          busy={isThinking || isWorking}
          busyLabel={isWorking ? "Working" : planMode ? "Planning" : "Thinking"}
          toast={statusToast}
          collapseThinking={collapseAllThinking}
          collapseDiffs={collapseAllDiffs}
          hasThinking={hasThinking}
          hasDiffs={hasDiffs}
          planMode={planMode}
        />
      </box>
    </box>
  );
}
