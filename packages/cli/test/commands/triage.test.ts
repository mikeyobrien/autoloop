import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunRecord } from "@mobrienv/autoloop-core/registry/types";
import { afterEach, describe, expect, it } from "vitest";
import { triageJson } from "../../src/commands/triage.js";

function record(overrides: Partial<RunRecord>): RunRecord {
  return {
    run_id: "run-1",
    status: "waiting",
    preset: "autocode",
    objective: "",
    trigger: "cli",
    project_dir: "",
    work_dir: "",
    state_dir: "",
    journal_file: "",
    parent_run_id: "",
    backend: "",
    backend_args: [],
    created_at: "2026-06-01T00:00:00Z",
    updated_at: "2026-06-01T00:01:40Z",
    iteration: 1,
    max_iterations: 10,
    stop_reason: "",
    latest_event: "",
    isolation_mode: "",
    worktree_name: "",
    worktree_path: "",
    ...overrides,
  };
}

describe("triageJson parked waits", () => {
  let projectDir = "";

  afterEach(() => {
    if (projectDir) rmSync(projectDir, { recursive: true, force: true });
  });

  it("counts a waiting run and recommends resume instead of a new run (#76)", () => {
    projectDir = mkdtempSync(join(tmpdir(), "autoloop-triage-wait-"));
    const stateDir = join(projectDir, ".autoloop");
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(
      join(stateDir, "registry.jsonl"),
      `${JSON.stringify(record({ run_id: "parked-1", status: "waiting" }))}\n`,
    );

    const parsed = JSON.parse(triageJson(projectDir)) as {
      quick_ref: { active_runs: number; waiting_runs: number };
      recommended_commands: string[];
    };
    expect(parsed.quick_ref.active_runs).toBe(0);
    expect(parsed.quick_ref.waiting_runs).toBe(1);
    expect(parsed.recommended_commands[0]).toBe(
      "autoloop loops show parked-1 --json",
    );
    expect(parsed.recommended_commands).toContain("autoloop resume parked-1");
  });
});
