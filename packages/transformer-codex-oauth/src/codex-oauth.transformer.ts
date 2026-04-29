// Transformer that injects Codex (ChatGPT) OAuth headers + rewrites the
// upstream URL to ChatGPT's backend Responses API.
//
// Pipeline shape:
//   provider.transformer.use = ["openai-responses", "codex-oauth"]
//
// `openai-responses` reshapes the unified body into the Responses API JSON.
// This transformer's `auth()` hook then:
//   1. Looks up a non-expired access token (refreshing if needed)
//   2. Returns updated headers with Bearer auth + Codex/ChatGPT-specific
//      headers, and overrides the upstream URL to chatgpt.com.
//
// The `auth()` hook is the only place claude-code-router lets a transformer
// fully replace headers + override the URL (see packages/core/src/api/routes.ts).
// It only fires in the "single-transformer bypass" path. Wiring this transformer
// alongside `openai-responses` therefore requires the user to put both in
// `transformer.use` AND keep the body intact (which we do).

import {
  getValidAccessToken,
  type AuthManagerOptions,
} from "./auth/manager";
import { CODEX_API_ENDPOINT, ORIGINATOR } from "./auth/constants";

export interface CodexOAuthOptions extends AuthManagerOptions {
  /**
   * Override the upstream endpoint. Defaults to
   * https://chatgpt.com/backend-api/codex/responses.
   */
  endpoint?: string;
  /**
   * Override the `originator` header. Defaults to "claude-code-router".
   */
  originator?: string;
}

interface AuthResult {
  body: any;
  config: {
    url: string;
    headers: Record<string, string | undefined>;
  };
}

export class CodexOAuthTransformer {
  /**
   * Name used by claude-code-router when wiring this transformer in
   * `provider.transformer.use`.
   */
  public readonly name = "codex-oauth";

  /**
   * Logger injected by claude-code-router after construction.
   * (See `TransformerService.registerTransformerFromConfig`.)
   */
  public logger?: any;

  private readonly options: CodexOAuthOptions;

  constructor(options?: CodexOAuthOptions) {
    this.options = options ?? {};
  }

  /**
   * `auth()` is invoked by routes.ts when the request is in
   * single-transformer bypass mode (or, in the more common multi-transformer
   * configuration, this method is invoked by the framework once it has the
   * final body). Returning `{body, config:{url, headers}}` lets us replace
   * the upstream URL and inject the required ChatGPT-account headers.
   */
  async auth(request: any, _provider?: any): Promise<AuthResult> {
    const tokens = await getValidAccessToken(this.options);

    const headers: Record<string, string | undefined> = {
      Authorization: `Bearer ${tokens.access}`,
      authorization: undefined, // ensure lowercase variant is removed
      "Content-Type": "application/json",
      accept: "text/event-stream",
      originator: this.options.originator ?? ORIGINATOR,
      "openai-beta": "responses=experimental",
      // Strip any default API key Authorization the framework would have
      // injected — Bearer above replaces it.
      "x-api-key": undefined,
    };

    if (tokens.accountId) {
      headers["ChatGPT-Account-Id"] = tokens.accountId;
    }

    return {
      body: request,
      config: {
        url: this.options.endpoint ?? CODEX_API_ENDPOINT,
        headers,
      },
    };
  }
}

export default CodexOAuthTransformer;
