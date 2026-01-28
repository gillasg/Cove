export interface ParsedError {
  file?: string;
  line?: number;
  column?: number;
  message: string;
  code?: string;
}

/**
 * Lightweight parser for common TS/ESLint style errors.
 * Used for presenting nicer errors; it's OK to be conservative.
 */
export function parseErrors(output: string): ParsedError[] {
  const out: ParsedError[] = [];
  const lines = output.split("\n");

  for (const line of lines) {
    // TypeScript: src/file.ts(10,5): error TS2345: message
    const tsc = line.match(/^(.+?)\((\d+),(\d+)\):\s*(?:error|warning)\s+(TS\d+|\w+):\s*(.+)$/);
    if (tsc) {
      out.push({
        file: tsc[1],
        line: Number(tsc[2]),
        column: Number(tsc[3]),
        code: tsc[4],
        message: tsc[5],
      });
      continue;
    }

    // file:line:col: message
    const generic = line.match(/^(.+?):(\d+):(\d+):\s*(.+)$/);
    if (generic) {
      out.push({
        file: generic[1],
        line: Number(generic[2]),
        column: Number(generic[3]),
        message: generic[4],
      });
      continue;
    }
  }

  return out;
}
