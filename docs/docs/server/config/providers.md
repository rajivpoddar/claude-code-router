---
sidebar_position: 2
---

# Providers Configuration

Detailed guide for configuring LLM providers.

## Supported Providers

### DeepSeek

```json
{
  "NAME": "deepseek",
  "HOST": "https://api.deepseek.com",
  "APIKEY": "your-api-key",
  "MODELS": ["deepseek-chat", "deepseek-coder"],
  "transformers": ["anthropic"]
}
```

### Groq

```json
{
  "NAME": "groq",
  "HOST": "https://api.groq.com/openai/v1",
  "APIKEY": "your-api-key",
  "MODELS": ["llama-3.3-70b-versatile"],
  "transformers": ["anthropic"]
}
```

### Gemini

```json
{
  "NAME": "gemini",
  "HOST": "https://generativelanguage.googleapis.com/v1beta",
  "APIKEY": "your-api-key",
  "MODELS": ["gemini-1.5-pro"],
  "transformers": ["anthropic"]
}
```

### OpenRouter

```json
{
  "NAME": "openrouter",
  "HOST": "https://openrouter.ai/api/v1",
  "APIKEY": "your-api-key",
  "MODELS": ["anthropic/claude-3.5-sonnet"],
  "transformers": ["anthropic"]
}
```

## Provider Configuration Options

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `NAME` | string | Yes | Unique provider identifier |
| `HOST` | string | Yes | API base URL |
| `APIKEY` | string | Yes | API authentication key |
| `MODELS` | string[] | No | List of available models |
| `transformers` | string[] | No | List of transformers to apply |

## Model Selection

When selecting a model in routing, use the format:

```
{provider-name},{model-name}
```

For example:

```
deepseek,deepseek-chat
```

## Codex (ChatGPT-Plus) OAuth Provider

Users with a ChatGPT-Plus / Pro subscription can route requests to OpenAI's
Codex backend (the same `/v1/responses`-shaped endpoint that powers the
official Codex CLI) instead of using a paid OpenAI API key. Authentication
goes through OAuth2 PKCE against `auth.openai.com`; tokens are cached on
disk and auto-refreshed.

This requires the
[`@rajivpoddar/transformer-codex-oauth`](https://www.npmjs.com/package/@rajivpoddar/transformer-codex-oauth)
external transformer. After `pnpm add @rajivpoddar/transformer-codex-oauth`,
authenticate once:

```bash
npx codex-oauth-cli login
# or, on a headless host:
npx codex-oauth-cli login --device
```

Then wire the provider in `~/.claude-code-router/config.json`:

```json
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

`openai-responses` reshapes the unified body into the Responses API format;
`codex-oauth` injects the Bearer token + ChatGPT-account headers and overrides
the upstream URL to `https://chatgpt.com/backend-api/codex/responses`.

See the package README for the full options reference and known limitations
(notably, no mid-stream 401 retry — the transformer refreshes proactively
within a 5-minute margin).

## Next Steps

- [Routing Configuration](/docs/config/routing) - Configure how requests are routed
- [Transformers](/docs/config/transformers) - Apply transformations to requests
