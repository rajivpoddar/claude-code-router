// Auth manager round-trips: load, refresh, force-refresh, JWT account-id parse.
// `fetch` is stubbed so no live network traffic occurs.

import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  getValidAccessToken,
  forceRefresh,
  resetCache,
  persistInitialTokens,
} from "../src/auth/manager";
import { saveAuth, setAuthPath, loadAuth } from "../src/auth/token-store";
import { extractAccountId } from "../src/auth/jwt";

const realFetch = globalThis.fetch;

function makeJwt(payload: Record<string, unknown>): string {
  const enc = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  return [enc({ alg: "none" }), enc(payload), ""].join(".");
}

describe("token-store + manager", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "codex-oauth-"));
    setAuthPath(join(dir, "auth.json"));
    resetCache();
  });

  afterEach(async () => {
    globalThis.fetch = realFetch;
    await rm(dir, { recursive: true, force: true });
  });

  it("returns a non-expired token without refreshing", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      throw new Error("should not refresh");
    }) as typeof fetch;

    await saveAuth({
      access: "good-access",
      refresh: "good-refresh",
      expires: Date.now() + 60 * 60 * 1000, // 1h ahead
      accountId: "acct-123",
    });

    const tokens = await getValidAccessToken();
    assert.equal(tokens.access, "good-access");
    assert.equal(tokens.accountId, "acct-123");
    assert.equal(fetchCalls, 0);
  });

  it("refreshes when within margin", async () => {
    let calledWithBody: string | undefined;
    globalThis.fetch = (async (
      url: string,
      init?: { body?: BodyInit }
    ) => {
      assert.equal(url, "https://auth.openai.com/oauth/token");
      calledWithBody = String(init?.body);
      return new Response(
        JSON.stringify({
          access_token: "fresh-access",
          refresh_token: "fresh-refresh",
          expires_in: 3600,
          id_token: makeJwt({ chatgpt_account_id: "acct-fresh" }),
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    await saveAuth({
      access: "stale-access",
      refresh: "stale-refresh",
      expires: Date.now() + 1000, // within margin
      accountId: "acct-old",
    });

    const tokens = await getValidAccessToken({ refresh_margin_s: 5 });
    assert.equal(tokens.access, "fresh-access");
    assert.equal(tokens.refresh, "fresh-refresh");
    assert.equal(tokens.accountId, "acct-fresh");
    assert.match(calledWithBody!, /grant_type=refresh_token/);
    assert.match(calledWithBody!, /refresh_token=stale-refresh/);

    // Persisted to disk.
    const reread = await loadAuth();
    assert.equal(reread?.access, "fresh-access");
  });

  it("forceRefresh always hits the network", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(
        JSON.stringify({
          access_token: `forced-${calls}`,
          refresh_token: "r",
          expires_in: 3600,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    await saveAuth({
      access: "ok",
      refresh: "r",
      expires: Date.now() + 24 * 3600 * 1000,
    });

    const a = await forceRefresh();
    const b = await forceRefresh();
    assert.equal(a.access, "forced-1");
    assert.equal(b.access, "forced-2");
  });

  it("dedupes concurrent refreshes via inflight promise", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      // Simulate slow refresh so concurrent callers race.
      await new Promise((r) => setTimeout(r, 10));
      return new Response(
        JSON.stringify({
          access_token: "shared",
          refresh_token: "r",
          expires_in: 3600,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    await saveAuth({
      access: "stale",
      refresh: "r",
      expires: Date.now() + 1000,
    });

    const [a, b, c] = await Promise.all([
      getValidAccessToken({ refresh_margin_s: 5 }),
      getValidAccessToken({ refresh_margin_s: 5 }),
      getValidAccessToken({ refresh_margin_s: 5 }),
    ]);
    assert.equal(a.access, "shared");
    assert.equal(b.access, "shared");
    assert.equal(c.access, "shared");
    assert.equal(calls, 1);
  });

  it("throws when no credentials are stored", async () => {
    await assert.rejects(
      () => getValidAccessToken(),
      /Codex OAuth credentials not found/
    );
  });

  it("persistInitialTokens stores extracted account id", async () => {
    const stored = await persistInitialTokens({
      access_token: "a",
      refresh_token: "r",
      expires_in: 3600,
      id_token: makeJwt({
        organizations: [{ id: "org-1" }],
      }),
    });
    assert.equal(stored.accountId, "org-1");
  });
});

describe("JWT account-id extraction", () => {
  it("prefers chatgpt_account_id", () => {
    const id = extractAccountId({
      access_token: makeJwt({
        chatgpt_account_id: "abc",
        organizations: [{ id: "ignore" }],
      }),
      refresh_token: "",
    });
    assert.equal(id, "abc");
  });

  it("falls back to organizations[0].id", () => {
    const id = extractAccountId({
      access_token: makeJwt({ organizations: [{ id: "org-2" }] }),
      refresh_token: "",
    });
    assert.equal(id, "org-2");
  });

  it("handles namespaced auth claim", () => {
    const id = extractAccountId({
      access_token: makeJwt({
        "https://api.openai.com/auth": { chatgpt_account_id: "ns" },
      }),
      refresh_token: "",
    });
    assert.equal(id, "ns");
  });

  it("returns undefined for unparseable token", () => {
    const id = extractAccountId({
      access_token: "not-a-jwt",
      refresh_token: "",
    });
    assert.equal(id, undefined);
  });
});
