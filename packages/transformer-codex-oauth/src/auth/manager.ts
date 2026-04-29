// Token lifecycle: load -> use -> refresh-when-stale.
//
// `getValidAccessToken` is the single function the transformer calls before
// every upstream request. It returns a non-expired access token, refreshing
// it if it's within REFRESH_MARGIN_MS of expiry. Concurrent calls during a
// refresh share the same in-flight promise.

import { CLIENT_ID, ISSUER, REFRESH_MARGIN_MS } from "./constants";
import { extractAccountId, type TokenResponse } from "./jwt";
import { loadAuth, saveAuth, type StoredAuth } from "./token-store";

let cached: StoredAuth | undefined;
let inflight: Promise<StoredAuth> | undefined;

export interface AuthManagerOptions {
  /** Override the default REFRESH_MARGIN_MS (in seconds). */
  refresh_margin_s?: number;
}

export async function getValidAccessToken(
  options?: AuthManagerOptions
): Promise<StoredAuth> {
  const margin =
    typeof options?.refresh_margin_s === "number"
      ? options.refresh_margin_s * 1000
      : REFRESH_MARGIN_MS;

  if (!cached) {
    const stored = await loadAuth();
    if (!stored) {
      throw new Error(
        "Codex OAuth credentials not found. Run `codex-oauth-cli login` to authenticate."
      );
    }
    cached = stored;
  }
  if (cached.expires - margin > Date.now()) {
    return cached;
  }
  if (inflight) return inflight;
  inflight = refreshNow(cached).finally(() => {
    inflight = undefined;
  });
  return inflight;
}

export async function forceRefresh(): Promise<StoredAuth> {
  if (!cached) {
    const stored = await loadAuth();
    if (!stored) throw new Error("Not authenticated");
    cached = stored;
  }
  if (inflight) return inflight;
  inflight = refreshNow(cached).finally(() => {
    inflight = undefined;
  });
  return inflight;
}

async function refreshNow(current: StoredAuth): Promise<StoredAuth> {
  const resp = await fetch(`${ISSUER}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: current.refresh,
      client_id: CLIENT_ID,
    }).toString(),
  });
  if (!resp.ok) {
    throw new Error(`Token refresh failed: ${resp.status}`);
  }
  const tokens = (await resp.json()) as TokenResponse;
  const accountId = extractAccountId(tokens) || current.accountId;
  const next: StoredAuth = {
    access: tokens.access_token,
    refresh: tokens.refresh_token || current.refresh,
    expires: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    accountId,
  };
  await saveAuth(next);
  cached = next;
  return next;
}

export async function persistInitialTokens(
  tokens: TokenResponse
): Promise<StoredAuth> {
  const auth: StoredAuth = {
    access: tokens.access_token,
    refresh: tokens.refresh_token,
    expires: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    accountId: extractAccountId(tokens),
  };
  await saveAuth(auth);
  cached = auth;
  return auth;
}

export function resetCache(): void {
  cached = undefined;
}
