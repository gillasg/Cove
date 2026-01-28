export async function startGitHubDeviceFlow(options) {
    const body = new URLSearchParams();
    body.set("client_id", options.clientId);
    if (options.scope)
        body.set("scope", options.scope);
    const res = await fetch("https://github.com/login/device/code", {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: options.signal,
    });
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`GitHub device code request failed (${res.status}): ${text || res.statusText}`);
    }
    const data = (await res.json());
    if (!data.device_code || !data.user_code || !data.verification_uri || !data.expires_in || !data.interval) {
        throw new Error("GitHub device code response missing required fields");
    }
    return data;
}
export async function pollGitHubDeviceToken(options) {
    const body = new URLSearchParams();
    body.set("client_id", options.clientId);
    body.set("device_code", options.deviceCode);
    body.set("grant_type", "urn:ietf:params:oauth:grant-type:device_code");
    const res = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: options.signal,
    });
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        return { error: "invalid_request", error_description: text || res.statusText };
    }
    const data = (await res.json());
    if (data && typeof data.access_token === "string") {
        return {
            access_token: data.access_token,
            token_type: String(data.token_type || "bearer"),
            scope: typeof data.scope === "string" ? data.scope : undefined,
        };
    }
    if (data && typeof data.error === "string") {
        return {
            error: data.error,
            error_description: typeof data.error_description === "string" ? data.error_description : undefined,
            error_uri: typeof data.error_uri === "string" ? data.error_uri : undefined,
        };
    }
    return { error: "invalid_request", error_description: "Unexpected token response" };
}
export function isGitHubDeviceTokenSuccess(x) {
    return x.access_token !== undefined;
}
