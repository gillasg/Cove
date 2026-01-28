export async function fetchCopilotToken(args) {
    const res = await fetch("https://api.github.com/copilot_internal/v2/token", {
        method: "GET",
        headers: {
            // GitHub expects the OAuth token here.
            Authorization: `token ${args.githubOAuthToken}`,
            Accept: "application/json",
            "User-Agent": "cove",
        },
        signal: args.signal,
    });
    const text = await res.text();
    if (!res.ok) {
        throw new Error(`Failed to fetch Copilot token: ${res.status} ${res.statusText}${text ? `\n${text}` : ""}`);
    }
    let json;
    try {
        json = JSON.parse(text);
    }
    catch {
        throw new Error("Failed to parse Copilot token response");
    }
    if (!json || typeof json !== "object") {
        throw new Error("Invalid Copilot token response");
    }
    const token = json.token;
    if (typeof token !== "string" || !token) {
        throw new Error("Copilot token response missing token");
    }
    return json;
}
