import test from "node:test";
import assert from "node:assert/strict";

import { parseAgentFlowConfig } from "../src/lib/config.mjs";

test("parseAgentFlowConfig accepts valid config", () => {
  const config = parseAgentFlowConfig({
    version: 1,
    name: "demo",
    maxIterations: 3,
    artifactsDir: "artifacts/agent-flow",
    stopOnFixFailure: true,
    stages: {
      gate: {
        command: "npm run gates",
        timeoutMs: 1000,
        env: { FOO: "bar" },
      },
      fix: {
        command: "bash .agentflow/fix-worker-pi.sh",
        timeoutMs: 2000,
      },
    },
  });

  assert.equal(config.version, 1);
  assert.equal(config.stages.gate.command, "npm run gates");
  assert.equal(config.stages.fix.timeoutMs, 2000);
});

test("parseAgentFlowConfig rejects missing gate stage", () => {
  assert.throws(() =>
    parseAgentFlowConfig({
      version: 1,
      maxIterations: 3,
      artifactsDir: "artifacts/agent-flow",
      stages: {},
    })
  );
});

test("parseAgentFlowConfig rejects legacy/unknown fields by shape validation", () => {
  assert.throws(() =>
    parseAgentFlowConfig({
      version: 2,
      maxIterations: 3,
      artifactsDir: "artifacts/agent-flow",
      stages: {
        gate: {
          command: "echo hi",
          timeoutMs: 100,
        },
      },
    })
  );
});

test("parseAgentFlowConfig supports workspace config", () => {
  const config = parseAgentFlowConfig({
    version: 1,
    maxIterations: 1,
    artifactsDir: "artifacts",
    workspace: {
      mode: "worktree",
      baseRef: "HEAD",
      cleanOnExit: true,
    },
    stages: {
      gate: {
        command: "echo hi",
        timeoutMs: 50,
      },
    },
  });

  assert.equal(config.workspace.mode, "worktree");
  assert.equal(config.workspace.baseRef, "HEAD");
});

test("parseAgentFlowConfig rejects invalid workspace mode", () => {
  assert.throws(() =>
    parseAgentFlowConfig({
      version: 1,
      maxIterations: 1,
      artifactsDir: "artifacts",
      workspace: {
        mode: "sandbox",
      },
      stages: {
        gate: {
          command: "echo hi",
          timeoutMs: 50,
        },
      },
    })
  );
});

test("parseAgentFlowConfig normalizes env values to strings", () => {
  const config = parseAgentFlowConfig({
    version: 1,
    maxIterations: 1,
    artifactsDir: "artifacts",
    stages: {
      gate: {
        command: "echo hi",
        timeoutMs: 50,
        env: { A: 1, B: false },
      },
    },
  });

  assert.deepEqual(config.stages.gate.env, { A: "1", B: "false" });
});
