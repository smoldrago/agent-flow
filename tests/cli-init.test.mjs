import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, "..", "src", "cli.mjs");

function makeTmpRepo() {
  return mkdtempSync(join(tmpdir(), "agent-flow-cli-init-"));
}

function runCli(args, cwd) {
  return spawnSync("node", [CLI_PATH, ...args], {
    cwd,
    encoding: "utf8",
  });
}

test("init writes required repo contract files and SPEC for empty repo", () => {
  const cwd = makeTmpRepo();
  const result = runCli(
    [
      "init",
      "--requirements",
      "Build a CLI to sync billing data",
      "--with-spec",
      "--yes",
    ],
    cwd
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);

  assert.ok(existsSync(join(cwd, "agentflow.json")));
  assert.ok(existsSync(join(cwd, "AGENTS.md")));
  assert.ok(existsSync(join(cwd, ".agentflow", "prompts", "fix-from-gates.md")));
  assert.ok(existsSync(join(cwd, ".agentflow", "bootstrap-report.json")));
  assert.ok(existsSync(join(cwd, "SPEC.md")));

  const agents = readFileSync(join(cwd, "AGENTS.md"), "utf8");
  assert.match(agents, /<!-- agent-flow:start -->/);
  assert.match(agents, /<!-- agent-flow:end -->/);

  const spec = readFileSync(join(cwd, "SPEC.md"), "utf8");
  assert.match(spec, /Build a CLI to sync billing data/);
  assert.match(spec, /Acceptance Criteria/);
});

test("init creates SPEC.md automatically for empty repo", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["init", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.ok(existsSync(join(cwd, "SPEC.md")));
});

test("init preserves AGENTS content outside managed markers", () => {
  const cwd = makeTmpRepo();
  writeFileSync(
    join(cwd, "AGENTS.md"),
    "# Local Notes\n\nKeep this line.\n\n<!-- agent-flow:start -->old<!-- agent-flow:end -->\n"
  );

  const first = runCli(["init", "--yes"], cwd);
  assert.equal(first.status, 0, first.stderr || first.stdout);

  const second = runCli(["init", "--yes"], cwd);
  assert.equal(second.status, 0, second.stderr || second.stdout);

  const agents = readFileSync(join(cwd, "AGENTS.md"), "utf8");
  assert.match(agents, /Keep this line\./);
  const markerCount = (agents.match(/<!-- agent-flow:start -->/g) || []).length;
  assert.equal(markerCount, 1);
});

test("init detects node profile and updates package scripts", () => {
  const cwd = makeTmpRepo();
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "demo", scripts: { test: "node --test" } }, null, 2)
  );

  const result = runCli(["init", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const pkg = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
  assert.equal(pkg.scripts["agent:loop"], "agent-flow run");

  const config = JSON.parse(readFileSync(join(cwd, "agentflow.json"), "utf8"));
  assert.equal(config.stages.gate.command, "npm run gates");
});

test("init generic profile omits fix stage until gate is configured", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["init", "--profile", "generic", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const config = JSON.parse(readFileSync(join(cwd, "agentflow.json"), "utf8"));
  assert.equal(config.stages.fix, null);
});

test("init supports python profile template", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["init", "--profile", "python", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const config = JSON.parse(readFileSync(join(cwd, "agentflow.json"), "utf8"));
  assert.equal(config.stages.gate.command, "pytest -q");
});

test("init writes pi fixer adapter script with executable permission", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["init", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const workerPath = join(cwd, ".agentflow", "fix-worker-pi.sh");
  assert.ok(existsSync(workerPath));
  const script = readFileSync(workerPath, "utf8");
  assert.match(script, /AGENT_LOOP_ITERATION/);
  assert.match(script, /AGENT_LOOP_GATE_LOG/);
  assert.match(script, /pi -p/);
  assert.match(script, /--tools/);
  assert.match(script, /PI_FIXER_TIMEOUT_SEC/);
  assert.match(script, /PI_FIXER_MODE/);
  assert.match(script, /--mode json/);
  assert.match(script, /pi-fixer-events-iter/);

  const mode = statSync(workerPath).mode & 0o777;
  assert.equal(mode, 0o755);
});

test("init supports custom --config output path", () => {
  const cwd = makeTmpRepo();
  const result = runCli(["init", "--config", ".agentflow/profiles/main.json", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  assert.ok(existsSync(join(cwd, ".agentflow", "profiles", "main.json")));
  const report = JSON.parse(readFileSync(join(cwd, ".agentflow", "bootstrap-report.json"), "utf8"));
  assert.equal(report.outputs.config, ".agentflow/profiles/main.json");
});

test("init supports requirements-file input", () => {
  const cwd = makeTmpRepo();
  const requirementsPath = join(cwd, "requirements.txt");
  writeFileSync(requirementsPath, "Build a Python API service");

  const result = runCli(["init", "--requirements-file", requirementsPath, "--with-spec", "--yes"], cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const spec = readFileSync(join(cwd, "SPEC.md"), "utf8");
  assert.match(spec, /Build a Python API service/);
});
