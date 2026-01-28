/** Standard error codes for tool failures. */
export const ToolErrorCodes = {
    INVALID_ARGS: "invalid_args",
    FILE_NOT_FOUND: "file_not_found",
    PERMISSION_DENIED: "permission",
    TIMEOUT: "timeout",
    WORKSPACE_ESCAPE: "workspace_escape",
    PARSE_ERROR: "parse_error",
    COMMAND_FAILED: "command_failed",
    UNKNOWN: "unknown",
};
const RETRYABLE_CODES = [
    ToolErrorCodes.INVALID_ARGS,
    ToolErrorCodes.FILE_NOT_FOUND,
    ToolErrorCodes.TIMEOUT,
    ToolErrorCodes.WORKSPACE_ESCAPE,
    ToolErrorCodes.PARSE_ERROR,
];
export function isRetryableError(code) {
    if (!code)
        return false;
    return RETRYABLE_CODES.includes(code);
}
