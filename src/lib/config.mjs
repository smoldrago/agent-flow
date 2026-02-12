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
