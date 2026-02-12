import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, "..", "src", "cli.mjs");

function makeTmpRepo() {
  return mkdtempSync(join(tmpdir(), "agent-flow-cli-doctor-"));
}

function runCli(args, cwd) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("doctor returns 0 for healthy config", () => {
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
          fix: {
            command: "bash -lc 'echo ok'",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["doctor"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /doctor: healthy/);
});

test("doctor returns 2 for invalid config", () => {
  const cwd = makeTmpRepo();
  writeFileSync(join(cwd, "agentflow.json"), JSON.stringify({ version: 2 }, null, 2));

  const result = runCli(["doctor"], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /config.version must be 1/);
});

test("doctor returns 2 when stage binary is missing", () => {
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
            command: "definitely-not-a-real-binary --run",
            timeoutMs: 5000,
          },
        },
      },
      null,
      2
    )
  );

  const result = runCli(["doctor"], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Missing binary for gate stage/);
});
