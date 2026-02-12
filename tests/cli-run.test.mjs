import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, "..", "src", "cli.mjs");

function makeTmpRepo() {
  return mkdtempSync(join(tmpdir(), "agent-flow-cli-run-"));
}

function runCli(args, cwd) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("cli run executes loop from config file", () => {
  const cwd = makeTmpRepo();

  writeFileSync(
    join(cwd, "agentflow.json"),
    JSON.stringify(
      {
        version: 1,
        maxIterations: 1,
        artifactsDir: "artifacts/agent-flow",
        stages: {
          gate: {
            command: "node -e \"process.exit(0)\"",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["run"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const summaryPath = join(cwd, "artifacts", "agent-flow", "summary.json");
  assert.ok(existsSync(summaryPath));
  const summary = JSON.parse(readFileSync(summaryPath, "utf8"));
  assert.equal(summary.converged, true);
});

test("cli run supports custom --config path", () => {
  const cwd = makeTmpRepo();
  const configPath = join(cwd, ".agentflow", "profiles", "strict.json");
  mkdirSync(join(cwd, ".agentflow", "profiles"), { recursive: true });
  writeFileSync(
    configPath,
    JSON.stringify(
      {
        version: 1,
        maxIterations: 1,
        artifactsDir: "artifacts/agent-flow",
        stages: {
          gate: {
            command: "node -e \"process.exit(0)\"",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["run", "--config", ".agentflow/profiles/strict.json"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("cli run fails for worktree mode outside git repo", () => {
  const cwd = makeTmpRepo();
  writeFileSync(
    join(cwd, "agentflow.json"),
    JSON.stringify(
      {
        version: 1,
        maxIterations: 1,
        artifactsDir: "artifacts/agent-flow",
        workspace: {
          mode: "worktree",
          cleanOnExit: true
        },
        stages: {
          gate: {
            command: "node -e \"process.exit(0)\"",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["run"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Git worktree mode requires a git repository/);
});

test("cli run fails when config is missing", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["run"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Cannot read config file/);
});

test("cli run rejects removed legacy flags", () => {
  const cwd = makeTmpRepo();
  writeFileSync(
    join(cwd, "agentflow.json"),
    JSON.stringify(
      {
        version: 1,
        maxIterations: 1,
        artifactsDir: "artifacts/agent-flow",
        stages: {
          gate: {
            command: "node -e \"process.exit(0)\"",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["run", "--max-iterations", "4"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Legacy flag removed/);
});

test("cli reports usage on unknown command", () => {
  const cwd = makeTmpRepo();
  mkdirSync(join(cwd, "sub"), { recursive: true });
  const result = runCli(["something-else"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage:/);
});
