import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runAgentLoop } from "../src/lib/run-loop.mjs";

function makeTmpDir() {
  return mkdtempSync(join(tmpdir(), "agent-flow-loop-"));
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
