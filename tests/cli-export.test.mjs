import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, "..", "src", "cli.mjs");

function makeTmpRepo() {
  return mkdtempSync(join(tmpdir(), "agent-flow-cli-export-"));
}

function runCli(args, cwd) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function writeSummary(cwd, filePath = "artifacts/agent-flow/summary.json") {
  const fullPath = join(cwd, filePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(
    fullPath,
    JSON.stringify(
      {
        startedAt: "2026-01-01T00:00:00.000Z",
        finishedAt: "2026-01-01T00:00:05.000Z",
        configPath: join(cwd, "agentflow.json"),
        converged: false,
        stopReason: "fix-fail",
        finalIteration: 1,
        iterations: [
          {
            iteration: 1,
            gate: { ok: false, timedOut: false, durationMs: 120, code: 1 },
            fix: { ok: false, timedOut: false, durationMs: 220, code: 2 },
          },
        ],
      },
      null,
      2
    )
  );
  return fullPath;
}

test("export prints normalized report to stdout", () => {
  const cwd = makeTmpRepo();
  writeSummary(cwd);

  const result = runCli(["export"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const report = JSON.parse(result.stdout);
  assert.equal(report.version, 1);
  assert.equal(report.result.stopReason, "fix-fail");
  assert.equal(report.stages.gate.runs, 1);
  assert.equal(report.stages.fix.failures, 1);
});

test("export writes report to --out path", () => {
  const cwd = makeTmpRepo();
  writeSummary(cwd);

  const outPath = join(cwd, "artifacts", "exports", "report.json");
  const result = runCli(["export", "--out", outPath], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.ok(existsSync(outPath));

  const report = JSON.parse(readFileSync(outPath, "utf8"));
  assert.equal(report.result.finalIteration, 1);
});

test("export supports custom --summary path", () => {
  const cwd = makeTmpRepo();
  writeSummary(cwd, ".agentflow/custom-summary.json");

  const result = runCli(["export", "--summary", ".agentflow/custom-summary.json"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const report = JSON.parse(result.stdout);
  assert.equal(report.source.summaryPath.endsWith(".agentflow/custom-summary.json"), true);
});

test("export fails when summary file is missing", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["export"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Cannot read summary file/);
});
