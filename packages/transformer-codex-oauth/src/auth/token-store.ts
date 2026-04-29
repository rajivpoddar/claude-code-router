// Persists the OAuth credential bundle to ~/.config/claude-code-router/codex/auth.json
// (or %APPDATA%\claude-code-router\codex\auth.json on Windows-style platforms via
// `homedir()`). File-based only — keychain integration is intentionally omitted to
// keep the published transformer dependency-free.

import { mkdir, readFile, writeFile, unlink, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

export interface StoredAuth {
  access: string;
  refresh: string;
  expires: number;
  accountId?: string;
}

const DEFAULT_DIR = join(homedir(), ".config", "claude-code-router", "codex");
const DEFAULT_FILE = join(DEFAULT_DIR, "auth.json");

let activeFile = DEFAULT_FILE;

/** Override the credentials path (primarily for tests). */
export function setAuthPath(path: string): void {
  activeFile = path;
}

export function authPath(): string {
  return activeFile;
}

export async function loadAuth(): Promise<StoredAuth | undefined> {
  try {
    const raw = await readFile(activeFile, "utf8");
    return JSON.parse(raw) as StoredAuth;
  } catch (err: any) {
    if (err?.code === "ENOENT") return undefined;
    throw err;
  }
}

export async function saveAuth(auth: StoredAuth): Promise<void> {
  await mkdir(dirname(activeFile), { recursive: true, mode: 0o700 });
  const tmp = `${activeFile}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(auth, null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
  await rename(tmp, activeFile);
}

export async function clearAuth(): Promise<void> {
  try {
    await unlink(activeFile);
  } catch (err: any) {
    if (err?.code !== "ENOENT") throw err;
  }
}
