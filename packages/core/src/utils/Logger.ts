type LogPayload = unknown;

export class Logger {
  private static enabled = false;

  static toggle(): boolean {
    Logger.enabled = !Logger.enabled;
    return Logger.enabled;
  }

  static setEnabled(enabled: boolean): void {
    Logger.enabled = enabled;
  }

  static debug(message: string, data?: LogPayload): void {
    if (!Logger.enabled) return;
    if (data === undefined) console.log(`[debug] ${message}`);
    else console.log(`[debug] ${message}`, data);
  }

  static llm(message: string, data?: LogPayload): void {
    if (!Logger.enabled) return;
    if (data === undefined) console.log(`[llm] ${message}`);
    else console.log(`[llm] ${message}`, data);
  }

  static tool(toolName: string, args: unknown, resultOrMessage?: unknown): void {
    if (!Logger.enabled) return;
    if (resultOrMessage === undefined) console.log(`[tool] ${toolName}`, args);
    else console.log(`[tool] ${toolName}`, args, resultOrMessage);
  }
}
