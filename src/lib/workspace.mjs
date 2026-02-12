import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, resolve, join } from "node:path";

import { runShell } from "./shell.mjs";

function resolvePath(cwd, targetPath) {
  return isAbsolute(targetPath) ? targetPath : resolve(cwd, targetPath);
}

async function ensureGitRepository(cwd) {
  const probe = await runShell("git rev-parse --show-toplevel", {
    cwd,
    timeoutMs: 15_000,
  });

  if (probe.code !== 0) {
    throw new Error("Git worktree mode requires a git repository");
  }

  return (probe.stdout || "").trim();
}

export async function prepareWorkspace(config, { cwd }) {
  const workspace = config?.workspace || { mode: "inplace", cleanOnExit: true, baseRef: "HEAD", path: "" };

  if (workspace.mode !== "worktree") {
    return {
      mode: "inplace",
      rootCwd: cwd,
      executionCwd: cwd,
      cleanOnExit: true,
      clean: async () => ({ cleaned: false }),
    };
  }

  const gitRoot = await ensureGitRepository(cwd);
  const baseRef = workspace.baseRef || "HEAD";

  let worktreePath = "";
  if (workspace.path) {
    worktreePath = resolvePath(cwd, workspace.path);
    mkdirSync(dirname(worktreePath), { recursive: true });
  } else {
    const parent = join(tmpdir(), "agent-flow-worktrees");
    mkdirSync(parent, { recursive: true });
    worktreePath = mkdtempSync(join(parent, "agent-flow-worktree-"));
  }

  if (existsSync(join(worktreePath, ".git")) || existsSync(join(worktreePath, ".gitignore"))) {
    throw new Error(`Worktree path already exists and appears initialized: ${worktreePath}`);
  }

  const add = await runShell(`git worktree add --detach "${worktreePath}" "${baseRef}"`, {
    cwd: gitRoot,
    timeoutMs: 60_000,
  });

  if (add.code !== 0) {
    throw new Error(`Failed to create git worktree at ${worktreePath}`);
  }

  return {
    mode: "worktree",
    rootCwd: cwd,
    executionCwd: worktreePath,
    cleanOnExit: workspace.cleanOnExit !== false,
    clean: async () => {
      if (workspace.cleanOnExit === false) {
        return { cleaned: false };
      }

      const remove = await runShell(`git worktree remove --force "${worktreePath}"`, {
        cwd: gitRoot,
        timeoutMs: 60_000,
      });

      if (remove.code !== 0) {
        throw new Error(`Failed to cleanup worktree: ${worktreePath}`);
      }

      return { cleaned: true };
    },
  };
}
