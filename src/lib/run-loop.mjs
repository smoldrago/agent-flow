import { mkdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

import { runShell } from "./shell.mjs";
import { prepareWorkspace } from "./workspace.mjs";

function resolvePath(cwd, targetPath) {
  return isAbsolute(targetPath) ? targetPath : resolve(cwd, targetPath);
}

function stageLogPath(outDir, iteration, stageName) {
  return join(outDir, `iter-${String(iteration).padStart(2, "0")}-${stageName}.log`);
}

async function runStage(stageName, stage, context) {
  const result = await runShell(stage.command, {
    cwd: context.executionCwd,
    timeoutMs: stage.timeoutMs,
    env: {
      AGENT_LOOP_ITERATION: String(context.iteration),
      AGENT_LOOP_STAGE: stageName,
      AGENT_LOOP_REPO_ROOT: context.repoRoot,
      AGENT_LOOP_WORKSPACE_ROOT: context.executionCwd,
      ...stage.env,
      ...context.extraEnv,
    },
  });

  const logFile = stageLogPath(context.outDir, context.iteration, stageName);
  writeFileSync(logFile, `${result.stdout}\n${result.stderr}`, "utf8");

  return {
    cmd: stage.command,
    ok: result.code === 0 && !result.timedOut,
    ...result,
    logFile,
  };
}

export async function runAgentLoop(config, { cwd = process.cwd(), configPath = "agentflow.json" } = {}) {
  const outDir = resolvePath(cwd, config.artifactsDir);
  mkdirSync(outDir, { recursive: true });

  const resolvedConfigPath = join(outDir, "resolved-config.json");
  writeFileSync(
    resolvedConfigPath,
    `${JSON.stringify({ configPath: resolvePath(cwd, configPath), config, cwd, loadedAt: new Date().toISOString() }, null, 2)}\n`,
    "utf8"
  );

  const workspace = await prepareWorkspace(config, { cwd });

  const summary = {
    startedAt: new Date().toISOString(),
    configPath: resolvePath(cwd, configPath),
    configName: config.name || "agent-flow",
    outDir,
    workspace: {
      mode: workspace.mode,
      rootCwd: cwd,
      executionCwd: workspace.executionCwd,
      cleanOnExit: workspace.cleanOnExit,
      cleaned: false,
    },
    iterations: [],
    converged: false,
    finalIteration: 0,
    stopReason: "",
  };

  try {
    for (let iteration = 1; iteration <= config.maxIterations; iteration++) {
      const record = {
        iteration,
        gate: null,
        fix: null,
      };

      record.gate = await runStage("gate", config.stages.gate, {
        repoRoot: cwd,
        executionCwd: workspace.executionCwd,
        outDir,
        iteration,
        extraEnv: {},
      });

      if (record.gate.ok) {
        summary.iterations.push(record);
        summary.converged = true;
        summary.finalIteration = iteration;
        summary.stopReason = "gate-pass";
        break;
      }

      if (!config.stages.fix) {
        summary.iterations.push(record);
        summary.finalIteration = iteration;
        summary.stopReason = "gate-fail-no-fix-stage";
        break;
      }

      record.fix = await runStage("fix", config.stages.fix, {
        repoRoot: cwd,
        executionCwd: workspace.executionCwd,
        outDir,
        iteration,
        extraEnv: {
          AGENT_LOOP_GATE_LOG: record.gate.logFile,
        },
      });

      summary.iterations.push(record);

      if (!record.fix.ok && config.stopOnFixFailure) {
        summary.finalIteration = iteration;
        summary.stopReason = "fix-fail";
        break;
      }
    }

    if (!summary.finalIteration) {
      summary.finalIteration = summary.iterations.length;
      summary.stopReason = summary.stopReason || "iteration-budget-exhausted";
    }
  } finally {
    const cleanup = await workspace.clean();
    summary.workspace.cleaned = !!cleanup.cleaned;
  }

  summary.finishedAt = new Date().toISOString();

  const summaryPath = join(outDir, "summary.json");
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");

  return {
    summary,
    summaryPath,
    resolvedConfigPath,
    outDir,
  };
}
