// Verifies the transformer's `auth()` hook returns the shape that
// claude-code-router's routes.ts expects: `{body, config:{url, headers}}`.

import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CodexOAuthTransformer } from "../src/codex-oauth.transformer";
import {
  CODEX_API_ENDPOINT,
  ORIGINATOR,
} from "../src/auth/constants";
import { resetCache } from "../src/auth/manager";
import { saveAuth, setAuthPath } from "../src/auth/token-store";

describe("CodexOAuthTransformer.auth()", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "codex-oauth-tx-"));
    setAuthPath(join(dir, "auth.json"));
    resetCache();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("injects Bearer + ChatGPT headers and overrides URL", async () => {
    await saveAuth({
      access: "tok-abc",
      refresh: "ref",
      expires: Date.now() + 60 * 60 * 1000,
      accountId: "acct-xyz",
    });

    const tx = new CodexOAuthTransformer();
    const reqBody = { model: "gpt-5", input: [] };
    const result = await tx.auth(reqBody);

    assert.equal(result.body, reqBody);
    assert.equal(result.config.url, CODEX_API_ENDPOINT);
    assert.equal(result.config.headers.Authorization, "Bearer tok-abc");
    assert.equal(result.config.headers["openai-beta"], "responses=experimental");
    assert.equal(result.config.headers.originator, ORIGINATOR);
    assert.equal(result.config.headers["ChatGPT-Account-Id"], "acct-xyz");
    assert.equal(result.config.headers.accept, "text/event-stream");
    // Lowercase `authorization` and `x-api-key` must be cleared so the
    // framework's default API-key header doesn't override our Bearer.
    assert.equal(result.config.headers.authorization, undefined);
    assert.equal(result.config.headers["x-api-key"], undefined);
  });

  it("omits ChatGPT-Account-Id when no accountId is stored", async () => {
    await saveAuth({
      access: "tok-noacct",
      refresh: "ref",
      expires: Date.now() + 60 * 60 * 1000,
    });

    const tx = new CodexOAuthTransformer();
    const result = await tx.auth({});
    assert.equal(result.config.headers["ChatGPT-Account-Id"], undefined);
  });

  it("respects custom endpoint + originator options", async () => {
    await saveAuth({
      access: "tok-custom",
      refresh: "ref",
      expires: Date.now() + 60 * 60 * 1000,
    });

    const tx = new CodexOAuthTransformer({
      endpoint: "https://example.test/api",
      originator: "my-fork",
    });
    const result = await tx.auth({});
    assert.equal(result.config.url, "https://example.test/api");
    assert.equal(result.config.headers.originator, "my-fork");
  });

  it("name is `codex-oauth` so config wiring matches docs", () => {
    const tx = new CodexOAuthTransformer();
    assert.equal(tx.name, "codex-oauth");
  });
});
