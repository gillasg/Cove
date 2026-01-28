/**
 * Tool output truncation utilities.
 * Prevents large outputs from blowing up context.
 */

const DEFAULT_MAX_CHARS = 8000;

export interface TruncateResult {
  text: string;
  truncated: boolean;
  originalLength: number;
}

/**
 * Truncates text in the middle, keeping both start and end visible.
 * This is better for tool outputs where both the beginning (headers, context)
 * and end (final result, error messages) are important.
 */
export function truncateToolOutput(
  output: string,
  maxChars = DEFAULT_MAX_CHARS
): TruncateResult {
  if (output.length <= maxChars) {
    return { text: output, truncated: false, originalLength: output.length };
  }

  const half = Math.floor(maxChars / 2);
  const truncatedChars = output.length - maxChars;
  const text =
    output.slice(0, half) +
    `\n\n... [${truncatedChars} chars truncated] ...\n\n` +
    output.slice(-half);

  return { text, truncated: true, originalLength: output.length };
}

/**
 * Truncates from the end only, keeping the beginning.
 * Useful for logs where the start is most important.
 */
export function truncateFromEnd(
  output: string,
  maxChars = DEFAULT_MAX_CHARS
): TruncateResult {
  if (output.length <= maxChars) {
    return { text: output, truncated: false, originalLength: output.length };
  }

  const truncatedChars = output.length - maxChars;
  const text =
    output.slice(0, maxChars) + `\n\n... [${truncatedChars} chars truncated]`;

  return { text, truncated: true, originalLength: output.length };
}
