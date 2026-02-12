import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runAgentLoop } from "../src/lib/run-loop.mjs";

function makeTmpDir() {
  return mkdtempSync(join(tmpdir(), "agent-flow-loop-"));
}

function runCmd(cwd, command) {
  const result = spawnSync("bash", ["-lc", command], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

function initGitRepo(cwd) {
  runCmd(cwd, "git init");
  runCmd(cwd, "git config user.email 'agent-flow-tests@example.com'");
  runCmd(cwd, "git config user.name 'Agent Flow Tests'");
  writeFileSync(join(cwd, "README.md"), "# fixture\n", "utf8");
  runCmd(cwd, "git add README.md");
  runCmd(cwd, "git commit -m 'init'");
}

test("runAgentLoop converges when gate passes on first iteration", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    name: "test",
    maxIterations: 3,
    artifactsDir: "artifacts/agent-flow",
    stopOnFixFailure: true,
    stages: {
      gate: {
        command: "node -e \"process.exit(0)\"",
        timeoutMs: 5_000,
        env: {},
      },
      fix: null,
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.converged, true);
  assert.equal(result.summary.stopReason, "gate-pass");
  assert.equal(result.summary.finalIteration, 1);
  assert.ok(existsSync(result.summaryPath));
});

test("runAgentLoop stops when gate fails and no fix stage exists", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 2,
    artifactsDir: "artifacts/agent-flow",
    stages: {
      gate: {
        command: "node -e \"process.exit(1)\"",
        timeoutMs: 5_000,
      },
      fix: null,
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.converged, false);
  assert.equal(result.summary.stopReason, "gate-fail-no-fix-stage");
  assert.equal(result.summary.finalIteration, 1);
});

test("runAgentLoop uses fix stage and converges on second iteration", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 3,
    artifactsDir: "artifacts/agent-flow",
    stages: {
      gate: {
        command: "node -e \"process.exit(process.env.AGENT_LOOP_ITERATION==='1'?1:0)\"",
        timeoutMs: 5_000,
      },
      fix: {
        command: "node -e \"const fs=require('node:fs');process.exit(fs.existsSync(process.env.AGENT_LOOP_GATE_LOG)?0:1)\"",
        timeoutMs: 5_000,
      },
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.converged, true);
  assert.equal(result.summary.finalIteration, 2);

  const summary = result.summary;
  assert.equal(summary.iterations[0].gate.ok, false);
  assert.equal(summary.iterations[0].fix.ok, true);
  assert.equal(summary.iterations[1].gate.ok, true);
  assert.ok(existsSync(summary.iterations[0].gate.logFile));
  assert.ok(existsSync(summary.iterations[0].fix.logFile));
});

test("runAgentLoop records fix failure stop reason", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 3,
    artifactsDir: "artifacts/agent-flow",
    stopOnFixFailure: true,
    stages: {
      gate: {
        command: "node -e \"process.exit(1)\"",
        timeoutMs: 5_000,
      },
      fix: {
        command: "node -e \"process.exit(2)\"",
        timeoutMs: 5_000,
      },
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.stopReason, "fix-fail");
  assert.equal(result.summary.finalIteration, 1);
});

test("runAgentLoop exhausts iteration budget when gate keeps failing", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 2,
    artifactsDir: "artifacts/agent-flow",
    stopOnFixFailure: false,
    stages: {
      gate: {
        command: "node -e \"process.exit(1)\"",
        timeoutMs: 5_000,
      },
      fix: {
        command: "node -e \"process.exit(0)\"",
        timeoutMs: 5_000,
      },
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.converged, false);
  assert.equal(result.summary.stopReason, "iteration-budget-exhausted");
  assert.equal(result.summary.finalIteration, 2);
});

test("runAgentLoop isolates execution in git worktree when enabled", async () => {
  const cwd = makeTmpDir();
  initGitRepo(cwd);

  const config = {
    version: 1,
    maxIterations: 1,
    artifactsDir: "artifacts/agent-flow",
    workspace: {
      mode: "worktree",
      cleanOnExit: true,
    },
    stages: {
      gate: {
        command: "node -e \"const fs=require('node:fs');fs.writeFileSync('worktree-marker.txt', process.cwd());process.exit(0)\"",
        timeoutMs: 10_000,
      },
      fix: null,
    },
  };

  const result = await runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") });
  assert.equal(result.summary.converged, true);
  assert.equal(result.summary.workspace.mode, "worktree");
  assert.equal(result.summary.workspace.cleaned, true);
  assert.equal(existsSync(join(cwd, "worktree-marker.txt")), false);
  assert.equal(existsSync(result.summary.workspace.executionCwd), false);
});

test("runAgentLoop fails if worktree mode is used outside git repo", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 1,
    artifactsDir: "artifacts/agent-flow",
    workspace: {
      mode: "worktree",
      cleanOnExit: true,
    },
    stages: {
      gate: {
        command: "node -e \"process.exit(0)\"",
        timeoutMs: 5_000,
      },
      fix: null,
    },
  };

  await assert.rejects(() => runAgentLoop(config, { cwd, configPath: join(cwd, "agentflow.json") }), /Git worktree mode requires a git repository/);
});

test("runAgentLoop writes summary and resolved config artifacts", async () => {
  const cwd = makeTmpDir();
  const config = {
    version: 1,
    maxIterations: 1,
    artifactsDir: "artifacts/agent-flow",
    stages: {
      gate: {
        command: "node -e \"process.exit(0)\"",
        timeoutMs: 5_000,
      },
      fix: null,
    },
  };

  const { summaryPath, resolvedConfigPath, outDir } = await runAgentLoop(config, {
    cwd,
    configPath: join(cwd, "agentflow.json"),
  });

  assert.ok(existsSync(summaryPath));
  assert.ok(existsSync(resolvedConfigPath));
  assert.ok(existsSync(join(outDir, "iter-01-gate.log")));

  const summary = JSON.parse(readFileSync(summaryPath, "utf8"));
  assert.equal(summary.converged, true);
});
