export class Logger {
    static enabled = false;
    static toggle() {
        Logger.enabled = !Logger.enabled;
        return Logger.enabled;
    }
    static setEnabled(enabled) {
        Logger.enabled = enabled;
    }
    static debug(message, data) {
        if (!Logger.enabled)
            return;
        if (data === undefined)
            console.log(`[debug] ${message}`);
        else
            console.log(`[debug] ${message}`, data);
    }
    static llm(message, data) {
        if (!Logger.enabled)
            return;
        if (data === undefined)
            console.log(`[llm] ${message}`);
        else
            console.log(`[llm] ${message}`, data);
    }
    static tool(toolName, args, resultOrMessage) {
        if (!Logger.enabled)
            return;
        if (resultOrMessage === undefined)
            console.log(`[tool] ${toolName}`, args);
        else
            console.log(`[tool] ${toolName}`, args, resultOrMessage);
    }
}
