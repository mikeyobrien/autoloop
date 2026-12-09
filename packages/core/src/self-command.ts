import { basename, resolve } from "node:path";
import { shellQuote } from "./utils.js";

/**
 * Build a POSIX-shell-safe command string that re-invokes the running CLI.
 *
 * - Missing `argv[1]` falls back to bare `"autoloop"`.
 * - Single-binary builds (bun --compile, Node SEA): `execPath` IS the CLI and
 *   `argv[1]` is a virtual bundle path, so re-invoke `execPath` bare.
 * - Node invocations: go through `execPath` + resolved `argv[1]` so checkout
 *   runs (`node packages/cli/dist/main.js`) never exec an ESM file via `/bin/sh`.
 */
export function resolveSelfCommand(
  argv: readonly string[],
  execPath: string = process.execPath,
): string {
  const entry = argv[1];
  if (!entry) return "autoloop";
  const execBase = basename(execPath);
  if (execBase !== "node" && !execBase.startsWith("node.")) {
    return shellQuote(execPath);
  }
  return `${shellQuote(execPath)} ${shellQuote(resolve(entry))}`;
}

/**
 * Split a POSIX-shell-quoted selfCommand string into `[executable, ...args]`.
 * Throws when empty or containing unterminated quotes/escapes so callers fail
 * fast instead of spawning broken shells (`if  "$@"` or literal quotes).
 */
export function parseSelfCommand(selfCmd: string): string[] {
  const words: string[] = [];
  let word = "";
  let quote: "'" | '"' | null = null;
  let escaped = false;
  let started = false;

  for (const char of selfCmd) {
    if (escaped) {
      word += char;
      escaped = false;
      started = true;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaped = true;
      started = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      else word += char;
      started = true;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        words.push(word);
        word = "";
        started = false;
      }
      continue;
    }
    word += char;
    started = true;
  }

  if (escaped || quote) throw new Error("invalid self command quoting");
  if (started) words.push(word);
  if (words.length === 0 || !words[0]) {
    throw new Error("self command is empty");
  }
  return words;
}

/** Format parsed command words back into a POSIX-shell-safe command string. */
export function formatSelfCommand(words: readonly string[]): string {
  if (words.length === 0 || !words[0]) {
    throw new Error("self command is empty");
  }
  return words.map((word) => shellQuote(word)).join(" ");
}
