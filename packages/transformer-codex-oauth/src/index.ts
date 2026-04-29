// Default export is the transformer class — claude-code-router constructs
// it as `new module(options)` (see packages/core/src/services/transformer.ts).

export { CodexOAuthTransformer, default } from "./codex-oauth.transformer";
export type { CodexOAuthOptions } from "./codex-oauth.transformer";

// Re-exports useful for the CLI helper and test code.
export {
  getValidAccessToken,
  forceRefresh,
  persistInitialTokens,
  resetCache,
} from "./auth/manager";
export {
  loadAuth,
  saveAuth,
  clearAuth,
  setAuthPath,
  authPath,
  type StoredAuth,
} from "./auth/token-store";
export { runBrowserLogin } from "./auth/pkce";
export { runDeviceLogin } from "./auth/device";
export {
  CODEX_API_ENDPOINT,
  ISSUER,
  CLIENT_ID,
  REFRESH_MARGIN_MS,
} from "./auth/constants";
