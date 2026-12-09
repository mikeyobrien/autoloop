export type RegistryStatus =
  | "running"
  | "waiting"
  | "completed"
  | "failed"
  | "timed_out"
  | "stopped";

export interface RunStatusCounts {
  running: number;
  waiting: number;
  completed: number;
  failed: number;
  timedOut: number;
  stopped: number;
}

/**
 * Count records by registry status. The switch is exhaustive: adding a
 * `RegistryStatus` member fails here until the new status has a bucket, which
 * is what kept `waiting` out of stats and triage after it landed.
 */
export function countRunsByStatus(
  statuses: readonly RegistryStatus[],
): RunStatusCounts {
  const counts: RunStatusCounts = {
    running: 0,
    waiting: 0,
    completed: 0,
    failed: 0,
    timedOut: 0,
    stopped: 0,
  };
  for (const status of statuses) {
    switch (status) {
      case "running":
        counts.running++;
        break;
      case "waiting":
        counts.waiting++;
        break;
      case "completed":
        counts.completed++;
        break;
      case "failed":
        counts.failed++;
        break;
      case "timed_out":
        counts.timedOut++;
        break;
      case "stopped":
        counts.stopped++;
        break;
      default: {
        const unreachable: never = status;
        return unreachable;
      }
    }
  }
  return counts;
}

/** A run that still owns the loop identity: live backend, or parked wait. */
export function isLiveStatus(status: RegistryStatus): boolean {
  switch (status) {
    case "running":
    case "waiting":
      return true;
    case "completed":
    case "failed":
    case "timed_out":
    case "stopped":
      return false;
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

export interface RunRecord {
  run_id: string;
  status: RegistryStatus;
  preset: string;
  /**
   * Absolute path to a single-file (`.toml`) preset, when the run was launched
   * from one. Lets `resume` reload config + topology from the file rather than
   * the project directory. Omitted/empty for directory presets.
   */
  preset_file?: string;
  objective: string;
  trigger: string;
  project_dir: string;
  work_dir: string;
  state_dir: string;
  journal_file: string;
  parent_run_id: string;
  backend: string;
  backend_args: string[];
  created_at: string;
  updated_at: string;
  iteration: number;
  max_iterations: number;
  stop_reason: string;
  latest_event: string;
  isolation_mode: string;
  worktree_name: string;
  worktree_path: string;
  pid?: number;
  worktree_merged?: boolean;
  worktree_merged_at?: string | null;
  worktree_merge_strategy?: string;
  // --- Verified-outcome ledger (q6p.2) ---------------------------------------
  // Persisted per-run outcome facts so ROI / A-B / regression analytics read a
  // real, gate-verified numerator instead of re-deriving from `status`. All
  // optional for back-compat with records written before this field existed.
  /**
   * Verified outcome of the run, distinct from `status`. `verified` means the
   * run cleared the deterministic completion gate chain (acceptance gate +
   * postconditions + tamper screen + provisional release). `held`/`failed`/
   * `stopped`/`running` mirror the terminal disposition.
   */
  outcome?: RunOutcome;
  /** Last metareview verdict observed for the run (CONTINUE/EXIT/UNKNOWN/...). */
  verdict?: string;
  /** Journaled cost in USD at terminal time (sum of backend.usage events). */
  cost_usd?: number;
  /** True iff the run completed through the verified gate chain. */
  acceptance_verified?: boolean;
  /**
   * The step in flight, written at step start and dropped by terminal writes.
   * `iteration` above stays the last completed step; resume relies on that.
   */
  current_step?: RunCurrentStep;
}

export interface RunCurrentStep {
  iteration: number;
  /** The single allowed role, or the allowed roles joined with ",". */
  role: string;
  backend_kind: string;
  /** "" means the harness default model. */
  model: string;
  started_at: string;
}

export type RunOutcome = "verified" | "held" | "failed" | "stopped" | "running";
