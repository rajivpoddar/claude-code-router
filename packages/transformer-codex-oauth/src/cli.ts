#!/usr/bin/env node
// Small CLI helper:
//   codex-oauth-cli login           Browser PKCE flow
//   codex-oauth-cli login --device  Device-code flow
//   codex-oauth-cli logout          Clear stored credentials
//   codex-oauth-cli status          Print expiry + path
//
// This is OPTIONAL — claude-code-router itself does not need to invoke this
// at runtime. It exists so users can authenticate once and have the
// transformer pick up the resulting credentials on subsequent requests.

import { runBrowserLogin } from "./auth/pkce";
import { runDeviceLogin } from "./auth/device";
import { persistInitialTokens } from "./auth/manager";
import { authPath, clearAuth, loadAuth } from "./auth/token-store";

async function main(): Promise<void> {
  const cmd = process.argv[2];
  switch (cmd) {
    case "login": {
      const useDevice = process.argv.includes("--device");
      const tokens = useDevice ? await runDeviceLogin() : await runBrowserLogin();
      const stored = await persistInitialTokens(tokens);
      // eslint-disable-next-line no-console
      console.log(
        `Authenticated. Account=${stored.accountId ?? "(unknown)"} Stored=${authPath()}`
      );
      return;
    }
    case "logout": {
      await clearAuth();
      // eslint-disable-next-line no-console
      console.log(`Cleared credentials at ${authPath()}`);
      return;
    }
    case "status": {
      const stored = await loadAuth();
      if (!stored) {
        // eslint-disable-next-line no-console
        console.log(`No credentials at ${authPath()}`);
        return;
      }
      const remaining = Math.max(0, stored.expires - Date.now());
      // eslint-disable-next-line no-console
      console.log(
        `Path=${authPath()} Account=${stored.accountId ?? "(unknown)"} ExpiresIn=${Math.round(remaining / 1000)}s`
      );
      return;
    }
    default:
      // eslint-disable-next-line no-console
      console.log(
        "Usage: codex-oauth-cli <login [--device] | logout | status>"
      );
      process.exit(cmd ? 1 : 0);
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
