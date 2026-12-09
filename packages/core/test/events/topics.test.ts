import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isCoordinationEvent, isSystemEvent } from "../../src/events/guards.js";
import {
  isCoordinationTopic,
  isCoreSystemTopic,
  isKnownCatalogTopic,
  isOperatorTopic,
  isRoutingTopic,
  JOURNAL_TOPICS,
} from "../../src/events/topics.js";
import type { FieldsEvent } from "../../src/events/types.js";

const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

function fieldsEvent(topic: string): FieldsEvent {
  return { shape: "fields", run: "r1", topic, fields: {} };
}

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === "dist" ||
        entry.name === "node_modules" ||
        entry.name === "test"
      ) {
        continue;
      }
      results.push(...walkSourceFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

/** Extract the 4th top-level argument of every `appendEvent(...)` call in source. */
function extractAppendEventTopics(source: string): string[] {
  const topics: string[] = [];
  const callRe = /\bappendEvent\s*\(/g;
  let match: RegExpExecArray | null = callRe.exec(source);
  while (match !== null) {
    // Skip the function declaration itself (`function appendEvent(...)`).
    const prefix = source.slice(Math.max(0, match.index - 20), match.index);
    if (/\bfunction\s+$/.test(prefix)) {
      match = callRe.exec(source);
      continue;
    }

    let i = match.index + match[0].length;
    let depth = 1;
    let argIdx = 0;
    let current = "";
    let quote: string | null = null;

    while (i < source.length && depth > 0) {
      const ch = source[i];
      if (quote) {
        current += ch;
        if (ch === "\\" && i + 1 < source.length) {
          current += source[i + 1];
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
        current += ch;
        i++;
        continue;
      }
      if (ch === "(" || ch === "[" || ch === "{") {
        depth++;
        current += ch;
      } else if (ch === ")" || ch === "]" || ch === "}") {
        depth--;
        if (depth === 0) {
          if (argIdx === 3) topics.push(current.trim());
          break;
        }
        current += ch;
      } else if (ch === "," && depth === 1) {
        if (argIdx === 3) {
          topics.push(current.trim());
          break;
        }
        argIdx++;
        current = "";
      } else {
        current += ch;
      }
      i++;
    }

    match = callRe.exec(source);
  }
  return topics;
}

function resolveConstantString(source: string, name: string): string | null {
  const re = new RegExp(
    `(?:export\\s+)?const\\s+${name}\\s*=\\s*["']([^"']+)["']`,
  );
  const m = source.match(re);
  return m ? m[1] : null;
}

describe("JOURNAL_TOPICS single source of truth", () => {
  it("classifies every system topic except loop.start as non-routing", () => {
    for (const [topic, meta] of Object.entries(JOURNAL_TOPICS)) {
      if (meta.system && topic !== "loop.start") {
        expect(
          isRoutingTopic(topic),
          `system topic "${topic}" must not be a routing topic`,
        ).toBe(false);
      }
      expect(isSystemEvent(fieldsEvent(topic))).toBe(isCoreSystemTopic(topic));
      expect(isCoordinationEvent(fieldsEvent(topic))).toBe(
        isCoordinationTopic(topic),
      );
    }
  });

  it("classifies wave.* prefixes as system and non-routing", () => {
    expect(isKnownCatalogTopic("wave.branch.start")).toBe(true);
    expect(isCoreSystemTopic("wave.branch.start")).toBe(true);
    expect(isSystemEvent(fieldsEvent("wave.branch.start"))).toBe(true);
    expect(isRoutingTopic("wave.branch.start")).toBe(false);
  });

  it("keeps past regression topics classified consistently across system and routing predicates", () => {
    // Regressions: #32 (ask.*), d6c32ff (backend.usage, hook.output),
    // d8ce604 (hook.output, hook.suspend), #99 (loop.resume), plus drifted
    // policy.* and metareview/completion/stage harness topics.
    const mustBeSystemNonRouting = [
      "loop.resume",
      "backend.usage",
      "backend.transient",
      "hook.output",
      "hook.suspend",
      "ask.pending",
      "ask.answered",
      "ask.timeout",
      "policy.file_modification_violation",
      "policy.frozen_path_violation",
      "review.verdict",
      "review.redirect",
      "completion.provisional",
      "completion.held",
      "stage.join",
      "task.gate",
      "operator.guidance.consumed",
    ];
    for (const topic of mustBeSystemNonRouting) {
      expect(isCoreSystemTopic(topic), `${topic} coreSystem`).toBe(true);
      expect(isSystemEvent(fieldsEvent(topic)), `${topic} isSystemEvent`).toBe(
        true,
      );
      expect(isRoutingTopic(topic), `${topic} routingTopic`).toBe(false);
    }

    expect(isOperatorTopic("operator.guidance")).toBe(true);
    expect(isCoreSystemTopic("operator.guidance")).toBe(false);
    expect(isRoutingTopic("operator.guidance")).toBe(false);
    expect(isKnownCatalogTopic("custom.user.topic")).toBe(false);
    expect(isRoutingTopic("custom.user.topic")).toBe(true);
  });

  it("registers every static appendEvent() topic written under packages/*/src", () => {
    // The only intentional dynamic (preset-defined) appendEvent topics live in
    // emit.ts evidence-gate rejections, where the preset names the blocked event.
    const allowedDynamic = new Set([
      "packages/harness/src/emit.ts:gate.blocked",
      "packages/harness/src/emit.ts:target",
    ]);

    const files = walkSourceFiles(join(REPO_ROOT, "packages"));
    const allSources = new Map<string, string>();
    for (const file of files) {
      allSources.set(file, readFileSync(file, "utf-8"));
    }

    const unregistered: string[] = [];
    for (const [file, source] of allSources) {
      const rel = relative(REPO_ROOT, file);
      for (const rawArg of extractAppendEventTopics(source)) {
        const literal = rawArg.match(/^["']([^"']+)["']$/);
        let topic: string | null = literal ? literal[1] : null;
        if (topic === null && /^[A-Z_][A-Z0-9_]*$/.test(rawArg)) {
          // Resolve exported constant from this file or any sibling source file.
          topic = resolveConstantString(source, rawArg);
          if (topic === null) {
            for (const other of allSources.values()) {
              topic = resolveConstantString(other, rawArg);
              if (topic !== null) break;
            }
          }
        }

        if (topic === null) {
          if (!allowedDynamic.has(`${rel}:${rawArg}`)) {
            unregistered.push(
              `${rel}: dynamic appendEvent topic \`${rawArg}\` — register static topics in packages/core/src/events/topics.ts`,
            );
          }
          continue;
        }

        if (!isKnownCatalogTopic(topic)) {
          unregistered.push(
            `${rel}: unregistered appendEvent topic "${topic}" — add it to JOURNAL_TOPICS in packages/core/src/events/topics.ts`,
          );
        }
      }
    }

    expect(unregistered).toEqual([]);
  });
});
