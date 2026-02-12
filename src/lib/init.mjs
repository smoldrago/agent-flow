import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const AGENT_FLOW_START = "<!-- agent-flow:start -->";
const AGENT_FLOW_END = "<!-- agent-flow:end -->";

function nowIso() {
  return new Date().toISOString();
}

function isRepoEffectivelyEmpty(cwd) {
  const entries = readdirSync(cwd).filter((name) => name !== ".git" && name !== ".DS_Store");
  return entries.length === 0;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function detectProfile(cwd, profileFlag) {
  if (profileFlag && profileFlag !== "auto") return profileFlag;
  if (existsSync(join(cwd, "package.json"))) return "node";
  if (existsSync(join(cwd, "pyproject.toml")) || existsSync(join(cwd, "requirements.txt"))) return "python";
  return "generic";
}

function buildConfigForProfile(profile) {
  if (profile === "python") {
    return {
      version: 1,
      name: "agent-flow",
      maxIterations: 4,
      artifactsDir: "artifacts/agent-flow",
      stopOnFixFailure: true,
      stages: {
        gate: {
          command: "pytest -q",
          timeoutMs: 720000,
          env: {},
        },
        fix: {
          command: "bash .agentflow/fix-worker-pi.sh",
          timeoutMs: 1200000,
          env: {},
        },
      },
    };
  }

  if (profile === "node") {
    return {
      version: 1,
      name: "agent-flow",
      maxIterations: 4,
      artifactsDir: "artifacts/agent-flow",
      stopOnFixFailure: true,
      stages: {
        gate: {
          command: "npm run gates",
          timeoutMs: 720000,
          env: {},
        },
        fix: {
          command: "bash .agentflow/fix-worker-pi.sh",
          timeoutMs: 1200000,
          env: {},
        },
      },
    };
  }

  return {
    version: 1,
    name: "agent-flow",
    maxIterations: 4,
    artifactsDir: "artifacts/agent-flow",
    stopOnFixFailure: true,
    stages: {
      gate: {
        command: "echo 'define your gate command in agentflow.json' && exit 1",
        timeoutMs: 720000,
        env: {},
      },
      fix: null,
    },
  };
}

function managedAgentsBlock() {
  return [
    AGENT_FLOW_START,
    "## Agent Flow Contract",
    "",
    "- Main automation command: `agent-flow run`",
    "- Config source of truth: `agentflow.json`",
    "- Validate setup first with: `agent-flow doctor`",
    "- Definition of done: gate stage passes",
    "- Artifacts: `artifacts/agent-flow/`",
    "",
    "When patching:",
    "1. Read failing gate logs from current iteration.",
    "2. Apply smallest correct fix.",
    "3. Do not change behavior outside required scope.",
    "4. Re-run gates through the loop.",
    "",
    "If `SPEC.md` exists, treat it as product contract.",
    AGENT_FLOW_END,
    "",
  ].join("\n");
}

function upsertAgentsFile(cwd) {
  const path = join(cwd, "AGENTS.md");
  const block = managedAgentsBlock();

  if (!existsSync(path)) {
    writeFileSync(path, `# AGENTS.md\n\n${block}`, "utf8");
    return;
  }

  const original = readFileSync(path, "utf8");
  const start = original.indexOf(AGENT_FLOW_START);
  const end = original.indexOf(AGENT_FLOW_END);

  if (start >= 0 && end > start) {
    const before = original.slice(0, start).replace(/\s*$/, "\n\n");
    const after = original.slice(end + AGENT_FLOW_END.length).replace(/^\s*/, "\n");
    writeFileSync(path, `${before}${block}${after}`.trimEnd() + "\n", "utf8");
    return;
  }

  const next = `${original.trimEnd()}\n\n${block}`;
  writeFileSync(path, `${next.trimEnd()}\n`, "utf8");
}

function writePromptTemplates(cwd) {
  const dir = join(cwd, ".agentflow", "prompts");
  mkdirSync(dir, { recursive: true });

  const fixPromptPath = join(dir, "fix-from-gates.md");
  if (!existsSync(fixPromptPath)) {
    writeFileSync(
      fixPromptPath,
      [
        "You are the repository fixer worker.",
        "",
        "Context:",
        "- iteration: {{AGENT_LOOP_ITERATION}}",
        "- gate log path: {{AGENT_LOOP_GATE_LOG}}",
        "",
        "Task:",
        "1. Read the gate log and identify root cause(s).",
        "2. Apply minimal code changes to make gates pass.",
        "3. Preserve existing architecture and style.",
        "4. Do not add unrelated refactors.",
      ].join("\n") + "\n",
      "utf8"
    );
  }

  const fixWorkerPath = join(cwd, ".agentflow", "fix-worker-pi.sh");
  if (!existsSync(fixWorkerPath)) {
    writeFileSync(
      fixWorkerPath,
      [
        "#!/usr/bin/env bash",
        "set -euo pipefail",
        "",
        "PROMPT_FILE=\".agentflow/prompts/fix-from-gates.md\"",
        "if [ ! -f \"$PROMPT_FILE\" ]; then",
        "  echo \"Missing prompt file: $PROMPT_FILE\" >&2",
        "  exit 1",
        "fi",
        "",
        "if ! command -v pi >/dev/null 2>&1; then",
        "  echo \"pi command not found in PATH\" >&2",
        "  exit 1",
        "fi",
        "",
        "PROMPT=$(cat \"$PROMPT_FILE\")",
        "PROMPT=${PROMPT//\{\{AGENT_LOOP_ITERATION\}\}/${AGENT_LOOP_ITERATION:-unknown}}",
        "PROMPT=${PROMPT//\{\{AGENT_LOOP_GATE_LOG\}\}/${AGENT_LOOP_GATE_LOG:-unknown}}",
        "",
        "CONTEXT_ARGS=(@AGENTS.md)",
        "if [ -f \"SPEC.md\" ]; then CONTEXT_ARGS+=(\"@SPEC.md\"); fi",
        "TOOLS=${PI_FIXER_TOOLS:-read,bash,edit,write}",
        "MODE=${PI_FIXER_MODE:-print}",
        "",
        "if [ \"$MODE\" = \"json\" ]; then",
        "  CMD=(pi --mode json --tools \"$TOOLS\")",
        "else",
        "  CMD=(pi -p --tools \"$TOOLS\")",
        "fi",
        "",
        "if [ -n \"${PI_FIXER_PROVIDER:-}\" ]; then CMD+=(--provider \"$PI_FIXER_PROVIDER\"); fi",
        "if [ -n \"${PI_FIXER_MODEL:-}\" ]; then CMD+=(--model \"$PI_FIXER_MODEL\"); fi",
        "if [ -n \"${PI_FIXER_THINKING:-}\" ]; then CMD+=(--thinking \"$PI_FIXER_THINKING\"); fi",
        "CMD+=(\"${CONTEXT_ARGS[@]}\" \"$PROMPT\")",
        "",
        "TIMEOUT_BIN=\"\"",
        "if command -v timeout >/dev/null 2>&1; then TIMEOUT_BIN=timeout; fi",
        "if command -v gtimeout >/dev/null 2>&1; then TIMEOUT_BIN=gtimeout; fi",
        "",
        "run_cmd() {",
        "  if [ -n \"${PI_FIXER_TIMEOUT_SEC:-}\" ] && [ -n \"$TIMEOUT_BIN\" ]; then",
        "    \"$TIMEOUT_BIN\" \"$PI_FIXER_TIMEOUT_SEC\" \"${CMD[@]}\"",
        "  else",
        "    \"${CMD[@]}\"",
        "  fi",
        "}",
        "",
        "if [ \"$MODE\" = \"json\" ]; then",
        "  EVENT_LOG_DIR=${PI_FIXER_EVENT_LOG_DIR:-artifacts/agent-flow}",
        "  mkdir -p \"$EVENT_LOG_DIR\"",
        "  EVENT_LOG=\"$EVENT_LOG_DIR/pi-fixer-events-iter-${AGENT_LOOP_ITERATION:-unknown}.jsonl\"",
        "  run_cmd | tee \"$EVENT_LOG\"",
        "else",
        "  run_cmd",
        "fi",
      ].join("\n") + "\n",
      "utf8"
    );
  }

  chmodSync(fixWorkerPath, 0o755);
}

function maybeWriteSpec(cwd, requirements, withSpec, repoWasEmpty) {
  const specPath = join(cwd, "SPEC.md");
  if (!withSpec && !repoWasEmpty) return false;
  if (existsSync(specPath) && !withSpec) return false;

  const requirementText = requirements?.trim() || "(No requirements supplied)";
  const template = [
    "# Project Specification",
    "",
    "## 1. Overview",
    `- Problem: ${requirementText}`,
    "- Users:",
    "- Value:",
    "",
    "## 2. Goals",
    "- Goal 1",
    "- Goal 2",
    "",
    "## 3. Non-Goals",
    "- Explicitly out of scope items",
    "",
    "## 4. Functional Requirements",
    "- FR-1:",
    "- FR-2:",
    "",
    "## 5. Non-Functional Requirements",
    "- Performance:",
    "- Reliability:",
    "- Security:",
    "- Observability:",
    "",
    "## 6. Milestones",
    "- M1:",
    "- M2:",
    "- M3:",
    "",
    "## 7. Acceptance Criteria",
    "- [ ] Criterion 1",
    "- [ ] Criterion 2",
    "",
    "## 8. Initial Gate Plan",
    "- syntax/lint/type/tests commands",
    "",
  ].join("\n");

  writeFileSync(specPath, template, "utf8");
  return true;
}

function maybeUpdatePackageJsonScripts(cwd) {
  const packagePath = join(cwd, "package.json");
  if (!existsSync(packagePath)) return false;

  const pkg = readJson(packagePath);
  pkg.scripts = pkg.scripts || {};
  pkg.scripts["agent:loop"] = "agent-flow run";
  writeJson(packagePath, pkg);
  return true;
}

function writeBootstrapReport(cwd, payload) {
  const dir = join(cwd, ".agentflow");
  mkdirSync(dir, { recursive: true });
  writeJson(join(dir, "bootstrap-report.json"), payload);
}

export function parseInitArgs(argv) {
  const args = {
    requirements: "",
    requirementsFile: "",
    profile: "auto",
    withSpec: false,
    configPath: "agentflow.json",
    yes: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];

    if (token === "--requirements") args.requirements = argv[++i] || "";
    else if (token === "--requirements-file") args.requirementsFile = argv[++i] || "";
    else if (token === "--profile") args.profile = argv[++i] || "";
    else if (token === "--with-spec") args.withSpec = true;
    else if (token === "--config") args.configPath = argv[++i] || "";
    else if (token === "--yes") args.yes = true;
    else throw new Error(`Unknown argument: ${token}`);
  }

  if (!args.configPath.trim()) throw new Error("--config must not be empty");
  const supportedProfiles = new Set(["auto", "node", "python", "go", "generic"]);
  if (!supportedProfiles.has(args.profile)) {
    throw new Error(`Unsupported profile: ${args.profile}`);
  }

  return args;
}

export function loadRequirements(cwd, args) {
  if (args.requirementsFile) {
    const path = resolve(cwd, args.requirementsFile);
    return readFileSync(path, "utf8");
  }
  return args.requirements || "";
}

export function initRepository(cwd, args) {
  const repoWasEmpty = isRepoEffectivelyEmpty(cwd);
  const profile = detectProfile(cwd, args.profile);
  const config = buildConfigForProfile(profile);
  const configPath = resolve(cwd, args.configPath);

  writeJson(configPath, config);
  upsertAgentsFile(cwd);
  writePromptTemplates(cwd);
  const wroteSpec = maybeWriteSpec(cwd, args.requirements, args.withSpec, repoWasEmpty);
  const updatedPackageScripts = maybeUpdatePackageJsonScripts(cwd);

  const report = {
    version: 1,
    timestamp: nowIso(),
    repoPath: cwd,
    detectedProfile: profile,
    inputs: {
      requirementsProvided: !!args.requirements.trim(),
      withSpec: !!args.withSpec,
      configPath: args.configPath,
    },
    outputs: {
      config: args.configPath,
      agents: "AGENTS.md",
      spec: wroteSpec ? "SPEC.md" : null,
      prompt: ".agentflow/prompts/fix-from-gates.md",
    },
    notes: [
      wroteSpec ? "Generated SPEC.md" : "SPEC.md not modified",
      updatedPackageScripts ? "Updated package.json scripts.agent:loop" : "package.json not detected",
    ],
  };

  writeBootstrapReport(cwd, report);

  return {
    profile,
    configPath,
    wroteSpec,
    updatedPackageScripts,
  };
}
