#!/usr/bin/env node

import { readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

import { parseConfigJson } from "./lib/config.mjs";
import { runDoctorChecks, parseDoctorArgs } from "./lib/doctor.mjs";
import { exportSummaryReport, parseExportArgs } from "./lib/export.mjs";
import { parseInitArgs, loadRequirements, initRepository } from "./lib/init.mjs";
import { runAgentLoop } from "./lib/run-loop.mjs";

const LEGACY_FLAGS = new Set([
  "--max-iterations",
  "--gate-cmd",
  "--patch-cmd",
  "--gate-timeout-ms",
  "--patch-timeout-ms",
]);

function usage() {
  return [
    "Usage:",
    "  agent-flow init [options]",
    "  agent-flow run [--config <path>]",
    "  agent-flow doctor [--config <path>]",
    "  agent-flow export [--summary <path>] [--out <path>]",
  ].join("\n");
}

function fail(message, exitCode = 1) {
  console.error(message);
  process.exit(exitCode);
}

function parseRunArgs(argv) {
  const args = {
    configPath: "agentflow.json",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];

    if (token === "--config") {
      args.configPath = argv[++i] || "";
      continue;
    }

    if (LEGACY_FLAGS.has(token)) {
      throw new Error(`Legacy flag removed: ${token}. Use config file policy only.`);
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  if (!args.configPath.trim()) {
    throw new Error("--config must not be empty");
  }

  return args;
}

function resolvePath(cwd, targetPath) {
  return isAbsolute(targetPath) ? targetPath : resolve(cwd, targetPath);
}

function readAndParseConfig(configPath) {
  let raw = "";
  try {
    raw = readFileSync(configPath, "utf8");
  } catch {
    throw new Error(`Cannot read config file: ${configPath}`);
  }

  return parseConfigJson(raw);
}

async function handleRun(argv) {
  const args = parseRunArgs(argv);
  const cwd = process.cwd();
  const configPath = resolvePath(cwd, args.configPath);
  const config = readAndParseConfig(configPath);

  const result = await runAgentLoop(config, { cwd, configPath });

  console.log(`agent loop summary: ${result.summaryPath}`);
  console.log(`converged: ${result.summary.converged ? "yes" : "no"}`);
  console.log(`stop reason: ${result.summary.stopReason}`);

  process.exit(result.summary.converged ? 0 : 1);
}

async function handleInit(argv) {
  const cwd = process.cwd();
  const args = parseInitArgs(argv);
  const requirements = loadRequirements(cwd, args);

  const result = initRepository(cwd, {
    ...args,
    requirements,
  });

  console.log(`initialized profile: ${result.profile}`);
  console.log(`config: ${result.configPath}`);
  if (result.wroteSpec) {
    console.log("wrote SPEC.md");
  }
}

async function handleDoctor(argv) {
  const cwd = process.cwd();
  const args = parseDoctorArgs(argv);
  const configPath = resolvePath(cwd, args.configPath);
  const config = readAndParseConfig(configPath);

  const health = runDoctorChecks(config);
  if (!health.ok) {
    for (const failure of health.failures) {
      console.error(`doctor: fail: ${failure}`);
    }
    for (const warning of health.warnings) {
      console.error(`doctor: warn: ${warning}`);
    }
    process.exit(2);
  }

  for (const warning of health.warnings) {
    console.log(`doctor: warn: ${warning}`);
  }
  console.log("doctor: healthy");
  process.exit(0);
}

async function handleExport(argv) {
  const cwd = process.cwd();
  const args = parseExportArgs(argv);
  const result = exportSummaryReport({
    cwd,
    summaryPath: args.summaryPath,
    outPath: args.outPath,
  });

  if (result.outputPath) {
    console.log(`exported report: ${result.outputPath}`);
  } else {
    process.stdout.write(result.payload);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];

  if (!command || command === "-h" || command === "--help") {
    console.log(usage());
    process.exit(0);
  }

  try {
    if (command === "run") {
      await handleRun(argv.slice(1));
      return;
    }

    if (command === "init") {
      await handleInit(argv.slice(1));
      process.exit(0);
    }

    if (command === "doctor") {
      try {
        await handleDoctor(argv.slice(1));
      } catch (error) {
        fail(String(error?.message || error), 2);
      }
      return;
    }

    if (command === "export") {
      await handleExport(argv.slice(1));
      process.exit(0);
    }

    throw new Error(`Unknown command: ${command}\n\n${usage()}`);
  } catch (error) {
    fail(String(error?.message || error), 1);
  }
}

main();
