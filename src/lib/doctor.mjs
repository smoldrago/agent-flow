import { spawnSync } from "node:child_process";

function firstBinaryFromCommand(command) {
  const trimmed = (command || "").trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s+/);
  return parts[0] || "";
}

function hasBinary(binary) {
  if (!binary) return false;
  const result = spawnSync("bash", ["-lc", `command -v ${binary}`], {
    encoding: "utf8",
  });
  return result.status === 0;
}

export function parseDoctorArgs(argv) {
  const args = {
    configPath: "agentflow.json",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--config") {
      args.configPath = argv[++i] || "";
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  if (!args.configPath.trim()) {
    throw new Error("--config must not be empty");
  }

  return args;
}

export function runDoctorChecks(config) {
  const failures = [];
  const warnings = [];

  const gateBinary = firstBinaryFromCommand(config.stages.gate.command);
  if (!hasBinary(gateBinary)) {
    failures.push(`Missing binary for gate stage: ${gateBinary}`);
  }

  if (config.stages.fix) {
    const fixBinary = firstBinaryFromCommand(config.stages.fix.command);
    if (!hasBinary(fixBinary)) {
      failures.push(`Missing binary for fix stage: ${fixBinary}`);
    }

    if (config.stages.fix.command.includes("pi") && !hasBinary("pi")) {
      failures.push("Pi CLI is required for configured fix stage but was not found in PATH");
    }
  }

  if (!hasBinary("docker")) {
    warnings.push("Docker not found (optional)");
  }

  return {
    ok: failures.length === 0,
    failures,
    warnings,
  };
}
