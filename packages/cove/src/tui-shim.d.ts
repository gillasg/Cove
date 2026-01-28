declare module "@cove/tui" {
  import type { Agent } from "@cove/core";

  export function runTUI(agent: Agent, opts?: { onClear?: () => Promise<Agent> }): void;
}
