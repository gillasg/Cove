import React from "react";
import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App, type AppProps } from "./App";
import type { Agent } from "@cove/core";
import type { TodoItem } from "./components";

export interface TUIConfig {
  onClear?: () => Agent | Promise<Agent>;
  onTodosChange?: (callback: ((todos: TodoItem[]) => void) | null) => void;
  getTodos?: () => TodoItem[];
  clearTodos?: () => void;
}

export async function runTUI(agent: Agent, config?: TUIConfig): Promise<void> {
  // Check for TTY
  try {
    const tty = require("tty") as { isatty: (fd: number) => boolean };
    if (!tty.isatty(0)) {
      console.error("TUI unavailable: stdin is not a TTY. Try running in a real terminal, or use: cove --cli");
      process.exit(1);
    }
  } catch {
    // If tty isn't available, just try to render.
  }

  // Force terminal size detection before creating renderer
  // This fixes issues where stdout.columns/rows are stale after Ctrl+C
  if (process.stdout.isTTY) {
    process.stdout.emit('resize');
  }

  const renderer = await createCliRenderer();
  
  const root = createRoot(renderer);
  root.render(
    <App 
      agent={agent} 
      renderer={renderer}
      onClear={config?.onClear}
      onTodosChange={config?.onTodosChange}
      getTodos={config?.getTodos}
      clearTodos={config?.clearTodos}
    />
  );
  
  renderer.start();
  
  // Force resize after start to fix stale terminal dimensions after Ctrl+C
  // Use setImmediate to ensure renderer is fully initialized
  setImmediate(() => {
    const width = process.stdout.columns || 80;
    const height = process.stdout.rows || 24;
    if (width > 0 && height > 0) {
      (renderer as any).handleResize?.(width, height);
    }
  });
}

// Export components for customization
export * from "./components";
export * from "./dialogs";
export { App, type AppProps };
export { theme, type Theme, SPINNER_FRAMES } from "./theme";
