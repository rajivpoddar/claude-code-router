// Endpoint + client constants for the Codex (ChatGPT) OAuth flow.
//
// CLIENT_ID matches the OpenAI-published Codex CLI client; the OAuth scope set
// (openid profile email offline_access) is the same one their CLI uses, and
// `codex_cli_simplified_flow=true` short-circuits the org-picker prompt.
//
// The resource server (CODEX_API_ENDPOINT) is the ChatGPT backend's Responses
// API, available to ChatGPT Plus / Pro subscribers under the
// `openai-beta: responses=experimental` header.

export const CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";
export const ISSUER = "https://auth.openai.com";
export const CODEX_API_ENDPOINT = "https://chatgpt.com/backend-api/codex/responses";
export const OAUTH_PORT = 1455;
export const OAUTH_REDIRECT_URI = `http://localhost:${OAUTH_PORT}/auth/callback`;
export const ORIGINATOR = "claude-code-router";
export const REFRESH_MARGIN_MS = 5 * 60 * 1000;
