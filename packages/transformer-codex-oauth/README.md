# @rajivpoddar/transformer-codex-oauth

claude-code-router transformer that routes traffic to the **Codex (ChatGPT)
backend Responses API** using your **ChatGPT-Plus / Pro subscription** instead
of an OpenAI API key.

## How it works

claude-code-router transformers can implement an `auth()` hook
(`packages/core/src/types/transformer.ts:39`) that runs before the upstream
HTTP call. The hook returns `{body, config:{url, headers}}` — claude-code-router
then merges those headers and uses that URL.

This package's `auth()` hook:

1. Loads the cached OAuth credential bundle from
   `~/.config/claude-code-router/codex/auth.json` (file mode `0600`).
2. Refreshes the access token via `auth.openai.com/oauth/token` if it's
   within 5 minutes of expiry (configurable via `refresh_margin_s`).
3. Returns headers that the ChatGPT backend Responses API requires:

   ```
   Authorization: Bearer <access_token>
   openai-beta: responses=experimental
   originator: claude-code-router
   ChatGPT-Account-Id: <account_id from id_token>
   accept: text/event-stream
   ```

4. Overrides the upstream URL to
   `https://chatgpt.com/backend-api/codex/responses`.

The body shape is `/v1/responses`-compatible. Pair this transformer with the
built-in `openai-responses` transformer (which handles request/response body
normalisation) to get a fully working ChatGPT-Plus backed provider.

## Install + configure

```bash
pnpm add @rajivpoddar/transformer-codex-oauth
# Or npm/yarn equivalents.
```

One-time login (browser PKCE flow on `localhost:1455`):

```bash
npx codex-oauth-cli login
```

Headless boxes — device-code flow:

```bash
npx codex-oauth-cli login --device
```

Inspect / clear:

```bash
npx codex-oauth-cli status
npx codex-oauth-cli logout
```

Wire it into your claude-code-router config (`~/.claude-code-router/config.json`)
under `transformers` (top-level external loader) and the provider's
`transformer.use`:

```jsonc
{
  "transformers": [
    {
      "path": "@rajivpoddar/transformer-codex-oauth",
      "options": { "refresh_margin_s": 300 }
    }
  ],
  "Providers": [
    {
      "name": "codex",
      "api_base_url": "https://chatgpt.com/backend-api/codex/responses",
      "api_key": "oauth-managed",
      "models": ["gpt-5", "gpt-5-pro", "gpt-5.5"],
      "transformer": {
        "use": ["openai-responses", "codex-oauth"]
      }
    }
  ]
}
```

## Options

| Key                | Type     | Default                                                   | Notes                                            |
| ------------------ | -------- | --------------------------------------------------------- | ------------------------------------------------ |
| `refresh_margin_s` | number   | 300                                                       | Refresh access token if expiry is within N sec.  |
| `endpoint`         | string   | `https://chatgpt.com/backend-api/codex/responses`         | Override for testing or alt environments.        |
| `originator`       | string   | `claude-code-router`                                      | `originator` request header.                     |

## Limitations

- **No mid-stream 401 retry.** claude-code-router's transformer interface only
  exposes a single pre-flight `auth()` hook; if the access token expires
  mid-stream, the request will fail and the user must retry. The transformer
  refreshes proactively (5 min margin by default) so this should be rare.
- **File-only credential storage.** Unlike the upstream raine fork, this
  transformer doesn't integrate with the macOS Keychain. Credentials live in
  `~/.config/claude-code-router/codex/auth.json` (mode `0600`). The directory
  is created with mode `0700`.
- **No multi-account support.** A single credential file is shared
  process-wide. Run separate claude-code-router instances with different
  `HOME` directories if you need multi-tenant routing.

## Provenance

OAuth flow ported from
[`raine/claude-code-proxy`](https://github.com/raine/claude-code-proxy)
(`src/providers/codex/auth/*`), adapted to claude-code-router's transformer
plugin model. The OpenAI Codex CLI client id, scope set, and
`codex_cli_simplified_flow=true` flag are reused as-is — they are the same
public values the official Codex CLI uses to talk to `auth.openai.com`.

## License

MIT.
