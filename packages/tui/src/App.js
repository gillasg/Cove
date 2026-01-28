import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { theme } from "./theme";
import { Chat, Input, StatusBar, TodoPanel, MessagePager, Header } from "./components";
import { Sessions, CopilotLogin, GitHubClientIdInput } from "./dialogs";
import { AbortError, loadSession, Logger, CommandHistory, shellManager, listModelsByProvider, resolveModelId, } from "@cove/core";
const SLASH_COMMANDS = [
    { cmd: "/help", description: "Show help" },
    { cmd: "/models", description: "List available models" },
    { cmd: "/provider", description: "Switch provider", hasSubmenu: true, submenuItems: [] },
    { cmd: "/model", description: "Switch model", hasSubmenu: true, submenuItems: [] },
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
export function App({ agent: initialAgent, renderer, onClear, onTodosChange, getTodos, clearTodos }) {
    const { width: termCols, height: termRows } = useTerminalDimensions();
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState([]);
    const [isThinking, setIsThinking] = useState(false);
    const [toolDrafts, setToolDrafts] = useState([]);
    const [agent, setAgent] = useState(initialAgent);
    const [showSessions, setShowSessions] = useState(false);
    const [showCopilotLogin, setShowCopilotLogin] = useState(false);
    const [showGitHubClientIdInput, setShowGitHubClientIdInput] = useState(false);
    const [pendingProviderSwitch, setPendingProviderSwitch] = useState(null);
    const [modelId, setModelId] = useState(initialAgent.getModelId());
    const [providerScope, setProviderScope] = useState("glm");
    const [todos, setTodos] = useState([]);
    const [pagerMessageIndex, setPagerMessageIndex] = useState(null);
    const [collapseAllThinking, setCollapseAllThinking] = useState(true);
    const [collapseAllDiffs, setCollapseAllDiffs] = useState(true);
    const [collapseAllSubagents, setCollapseAllSubagents] = useState(true);
    const [collapsedThinkingIds, setCollapsedThinkingIds] = useState(new Set());
    const [collapsedDiffIds, setCollapsedDiffIds] = useState(new Set());
    const [collapsedSubagentIds, setCollapsedSubagentIds] = useState(new Set());
    const [subagents, setSubagents] = useState(new Map());
    const [selectedSubagentId, setSelectedSubagentId] = useState(null);
    const [abortController, setAbortController] = useState(null);
    const abortControllerRef = useRef(null);
    const [queuedMessages, setQueuedMessages] = useState([]);
    const queuedMessagesRef = useRef([]);
    const [lastToolOutput, setLastToolOutput] = useState("");
    const [thinkingStartTime, setThinkingStartTime] = useState(null);
    const [isWorking, setIsWorking] = useState(false);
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
        const providers = Object.keys(modelsByProvider);
        return SLASH_COMMANDS.map((cmd) => {
            if (cmd.cmd === "/provider") {
                return {
                    ...cmd,
                    submenuItems: providers.map((p) => ({ value: p, label: p })),
                };
            }
            if (cmd.cmd === "/model") {
                const models = modelsByProvider[providerScope] || [];
                return {
                    ...cmd,
                    submenuItems: models.map((m) => ({ value: m.id, label: m.displayName })),
                };
            }
            return cmd;
        });
    }, [providerScope]);
    // Check if there are any thinking messages or diffs
    const hasThinking = useMemo(() => messages.some((m) => m.role === "thinking"), [messages]);
    const hasDiffs = useMemo(() => messages.some((m) => m.diff), [messages]);
    const addMessage = useCallback((msg) => {
        const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        setMessages((prev) => [...prev, { ...msg, id }]);
        return id;
    }, []);
    const updateMessage = useCallback((id, updates) => {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...updates } : m)));
    }, []);
    const handleSlashCommand = useCallback(async (cmd, arg) => {
        switch (cmd) {
            case "/help":
                addMessage({
                    role: "assistant",
                    content: `Available commands:\n${SLASH_COMMANDS.map((c) => `  ${c.cmd} - ${c.description}`).join("\n")}`,
                });
                break;
            case "/models": {
                const modelsByProvider = listModelsByProvider();
                let output = "Available models:\n";
                for (const [provider, models] of Object.entries(modelsByProvider)) {
                    if (models.length > 0) {
                        output += `\n${provider}:\n`;
                        for (const m of models) {
                            const current = m.id === modelId ? " (current)" : "";
                            output += `  ${m.id}${current}\n`;
                        }
                    }
                }
                addMessage({ role: "assistant", content: output });
                break;
            }
            case "/provider":
                if (arg) {
                    try {
                        const p = arg;
                        if (p === "copilot") {
                            const hasClientId = !!process.env.GITHUB_OAUTH_CLIENT_ID;
                            const hasToken = !!process.env.COPILOT_TOKEN;
                            setPendingProviderSwitch("copilot");
                            if (!hasClientId) {
                                setShowGitHubClientIdInput(true);
                                return;
                            }
                            if (!hasToken) {
                                setShowCopilotLogin(true);
                                return;
                            }
                        }
                        agent.setProvider(p);
                        setProviderScope(p);
                        setModelId(agent.getModelId());
                        addMessage({ role: "assistant", content: `Switched to provider: ${p}` });
                    }
                    catch (e) {
                        addMessage({ role: "assistant", content: `Error: ${e}` });
                    }
                }
                break;
            case "/model":
                if (arg) {
                    const resolved = resolveModelId(arg, providerScope);
                    if (resolved) {
                        agent.setModel(resolved);
                        setModelId(resolved);
                        addMessage({ role: "assistant", content: `Switched to model: ${resolved}` });
                    }
                    else {
                        addMessage({ role: "assistant", content: `Unknown model: ${arg}` });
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
                }
                catch (e) {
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
                }
                else {
                    const list = shells.map((s) => `  ${s.id}: ${s.command}`).join("\n");
                    addMessage({ role: "assistant", content: `Background shells:\n${list}` });
                }
                break;
            }
            case "/output":
                if (lastToolOutput) {
                    addMessage({ role: "assistant", content: `Last tool output:\n${lastToolOutput}` });
                }
                else {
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
                }
                else {
                    agent.clearConversation();
                }
                if (clearTodos)
                    clearTodos();
                setMessages([]);
                setTodos([]);
                setSubagents(new Map());
                break;
            case "/exit":
                shellManager.killAll();
                process.exit(0);
                break;
        }
    }, [agent, modelId, providerScope, addMessage, onClear, clearTodos, lastToolOutput]);
    const handleSubmit = useCallback(async (text) => {
        const trimmed = text.trim();
        if (!trimmed)
            return;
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
        let currentAssistantId = null;
        let currentThinkingId = null;
        let currentThinkingText = "";
        let currentAssistantText = "";
        try {
            await agent.chat(trimmed, {
                onChunk: (chunk) => {
                    if (!currentAssistantId) {
                        currentAssistantId = addMessage({ role: "assistant", content: chunk, isStreaming: true });
                        currentAssistantText = chunk;
                    }
                    else {
                        currentAssistantText += chunk;
                        updateMessage(currentAssistantId, { content: currentAssistantText });
                    }
                },
                onThinking: (text) => {
                    if (!currentThinkingId) {
                        currentThinkingId = addMessage({ role: "thinking", content: text });
                        currentThinkingText = text;
                    }
                    else {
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
                    const toolResult = result;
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
                            return prev.map((t) => t.index === delta.index
                                ? {
                                    ...t,
                                    name: delta.name ?? t.name,
                                    argsText: delta.argsText !== undefined ? (t.argsText ?? "") + delta.argsText : t.argsText,
                                }
                                : t);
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
                    setMessages((prev) => prev.map((m) => m.subagentId === id
                        ? {
                            ...m,
                            isStreaming: false,
                            durationMs: result.durationMs,
                            subagentFailed: !result.ok,
                            subagentSummary: result.summary,
                        }
                        : m));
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
                    setMessages((prev) => prev.map((m) => m.subagentId === subagentId
                        ? { ...m, subagentTools: [...(m.subagentTools || []), { name, args, success: undefined }] }
                        : m));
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
                        if (m.subagentId !== subagentId)
                            return m;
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
        }
        catch (e) {
            if (e instanceof AbortError) {
                if (currentAssistantId) {
                    updateMessage(currentAssistantId, { isStreaming: false, content: currentAssistantText + "\n[Aborted]" });
                }
            }
            else {
                addMessage({ role: "assistant", content: `Error: ${e}` });
            }
        }
        finally {
            setIsThinking(false);
            setIsWorking(false);
            setThinkingStartTime(null);
            setAbortController(null);
            abortControllerRef.current = null;
            setToolDrafts([]);
            // Process queued messages
            if (queuedMessages.length > 0) {
                const [nextMsg, ...rest] = queuedMessages;
                setQueuedMessages(rest);
                queuedMessagesRef.current = rest;
                setTimeout(() => handleSubmit(nextMsg), 0);
            }
        }
    }, [agent, addMessage, updateMessage, handleSlashCommand, queuedMessages]);
    const handleQueue = useCallback((text) => {
        setQueuedMessages((prev) => {
            const next = [...prev, text];
            queuedMessagesRef.current = next;
            return next;
        });
    }, []);
    const handleSessionSelect = useCallback((session) => {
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
            }
            else {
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
            }
            else if (messages.length > 0) {
                setPagerMessageIndex(messages.length - 1);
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
            if (subagentIds.length === 0)
                return;
            if (!selectedSubagentId) {
                setSelectedSubagentId(subagentIds[0]);
            }
            else {
                const currentIdx = subagentIds.indexOf(selectedSubagentId);
                const nextIdx = (currentIdx + 1) % subagentIds.length;
                setSelectedSubagentId(subagentIds[nextIdx]);
            }
            return;
        }
    });
    // Get context usage
    const contextUsage = useMemo(() => agent.getContextUsage(), [agent, messages]);
    // Render sessions dialog
    if (showSessions) {
        return (_jsx("box", { flexDirection: "column", height: termRows, backgroundColor: theme.bg, children: _jsx(Sessions, { onSelect: handleSessionSelect, onClose: () => setShowSessions(false) }) }));
    }
    if (showGitHubClientIdInput) {
        return (_jsx("box", { flexDirection: "column", height: termRows, backgroundColor: theme.bg, children: _jsx(GitHubClientIdInput, { onComplete: (result) => {
                    setShowGitHubClientIdInput(false);
                    if (!result.ok) {
                        setPendingProviderSwitch(null);
                        if (!result.cancelled)
                            addMessage({ role: "assistant", content: `Error: ${result.error || "Cancelled"}` });
                        return;
                    }
                    // Continue with Copilot login if that was the intent.
                    if (pendingProviderSwitch === "copilot") {
                        if (!process.env.COPILOT_TOKEN) {
                            setShowCopilotLogin(true);
                        }
                        else {
                            agent.setProvider("copilot");
                            setProviderScope("copilot");
                            setModelId(agent.getModelId());
                            addMessage({ role: "assistant", content: "Switched to provider: copilot" });
                            setPendingProviderSwitch(null);
                        }
                    }
                } }) }));
    }
    if (showCopilotLogin) {
        const clientId = process.env.GITHUB_OAUTH_CLIENT_ID || "";
        return (_jsx("box", { flexDirection: "column", height: termRows, backgroundColor: theme.bg, children: _jsx(CopilotLogin, { clientId: clientId, onComplete: (result) => {
                    setShowCopilotLogin(false);
                    if (!result.ok) {
                        setPendingProviderSwitch(null);
                        if (!result.cancelled)
                            addMessage({ role: "assistant", content: `Error: ${result.error}` });
                        return;
                    }
                    agent.setProvider("copilot");
                    setProviderScope("copilot");
                    setModelId(agent.getModelId());
                    addMessage({ role: "assistant", content: "Switched to provider: copilot" });
                    setPendingProviderSwitch(null);
                } }) }));
    }
    // Render message pager
    if (pagerMessageIndex !== null && messages[pagerMessageIndex]) {
        const msg = messages[pagerMessageIndex];
        return (_jsx(MessagePager, { title: msg.role === "assistant" ? "Assistant" : msg.role === "user" ? "You" : msg.toolName || "Tool", content: msg.content, termRows: termRows, termCols: termCols, onClose: () => setPagerMessageIndex(null) }));
    }
    return (_jsx("box", { flexDirection: "row", height: termRows, backgroundColor: theme.bg, alignItems: "stretch", children: _jsxs("box", { flexDirection: "column", width: "100%", height: termRows, flexGrow: 1, flexShrink: 1, backgroundColor: theme.bg, minHeight: 0, children: [_jsx(Header, { isActive: isThinking }), _jsx(TodoPanel, { todos: todos, isThinking: isThinking }), _jsx(Chat, { messages: messages, toolDrafts: toolDrafts, collapseAllDiffs: collapseAllDiffs, collapseAllThinking: collapseAllThinking, collapseAllSubagents: collapseAllSubagents, collapsedThinkingIds: collapsedThinkingIds, collapsedDiffIds: collapsedDiffIds, collapsedSubagentIds: collapsedSubagentIds, onToggleThinking: (id) => setCollapsedThinkingIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(id))
                            next.delete(id);
                        else
                            next.add(id);
                        return next;
                    }), onToggleDiff: (id) => setCollapsedDiffIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(id))
                            next.delete(id);
                        else
                            next.add(id);
                        return next;
                    }), onToggleSubagent: (id) => setCollapsedSubagentIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(id))
                            next.delete(id);
                        else
                            next.add(id);
                        return next;
                    }), selectedSubagentId: selectedSubagentId, onSubagentSelect: setSelectedSubagentId }), _jsx(Input, { value: input, onChange: setInput, onSubmit: handleSubmit, disabled: false, isStreaming: isThinking, queuedMessages: queuedMessages, onQueue: handleQueue, history: commandHistory, slashCommands: slashCommandsWithSubmenus, onSlashCommand: handleSlashCommand }), _jsx(StatusBar, { model: modelId, contextUsage: contextUsage, busy: isThinking || isWorking, busyLabel: isWorking ? "Working" : "Thinking", collapseThinking: collapseAllThinking, collapseDiffs: collapseAllDiffs, hasThinking: hasThinking, hasDiffs: hasDiffs })] }) }));
}
