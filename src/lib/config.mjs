function ensureObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function parsePositiveInteger(value, label) {
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) {
    throw new Error(`${label} must be an integer >= 1`);
  }
  return numeric;
}

function parseEnv(input, label) {
  if (input == null) return {};
  ensureObject(input, label);

  const env = {};
  for (const [key, value] of Object.entries(input)) {
    if (!key.trim()) {
      throw new Error(`${label} has an empty key`);
    }
    env[key] = String(value);
  }
  return env;
}

function parseStage(input, label) {
  ensureObject(input, label);

  if (typeof input.command !== "string" || !input.command.trim()) {
    throw new Error(`${label}.command must be a non-empty string`);
  }

  return {
    command: input.command,
    timeoutMs: parsePositiveInteger(input.timeoutMs, `${label}.timeoutMs`),
    env: parseEnv(input.env, `${label}.env`),
  };
}

function parseWorkspace(input) {
  if (input == null) {
    return {
      mode: "inplace",
      baseRef: "HEAD",
      path: "",
      cleanOnExit: true,
    };
  }

  ensureObject(input, "config.workspace");

  const mode = input.mode || "inplace";
  if (mode !== "inplace" && mode !== "worktree") {
    throw new Error("config.workspace.mode must be one of: inplace, worktree");
  }

  if (input.path != null && (typeof input.path !== "string" || !input.path.trim())) {
    throw new Error("config.workspace.path must be a non-empty string when provided");
  }

  if (input.baseRef != null && (typeof input.baseRef !== "string" || !input.baseRef.trim())) {
    throw new Error("config.workspace.baseRef must be a non-empty string when provided");
  }

  return {
    mode,
    baseRef: typeof input.baseRef === "string" && input.baseRef.trim() ? input.baseRef.trim() : "HEAD",
    path: typeof input.path === "string" && input.path.trim() ? input.path.trim() : "",
    cleanOnExit: input.cleanOnExit !== false,
  };
}

export function parseAgentFlowConfig(raw) {
  ensureObject(raw, "config");

  if (raw.version !== 1) {
    throw new Error("config.version must be 1");
  }

  if (typeof raw.artifactsDir !== "string" || !raw.artifactsDir.trim()) {
    throw new Error("config.artifactsDir must be a non-empty string");
  }

  const maxIterations = parsePositiveInteger(raw.maxIterations, "config.maxIterations");

  ensureObject(raw.stages, "config.stages");
  if (!raw.stages.gate) {
    throw new Error("config.stages.gate is required");
  }

  const gate = parseStage(raw.stages.gate, "config.stages.gate");
  const fix = raw.stages.fix ? parseStage(raw.stages.fix, "config.stages.fix") : null;

  return {
    version: 1,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "agent-flow",
    maxIterations,
    artifactsDir: raw.artifactsDir,
    stopOnFixFailure: raw.stopOnFixFailure !== false,
    workspace: parseWorkspace(raw.workspace),
    stages: {
      gate,
      fix,
    },
  };
}

export function parseConfigJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON: ${String(error?.message || error)}`);
  }

  return parseAgentFlowConfig(parsed);
}
