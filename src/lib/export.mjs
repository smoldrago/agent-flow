import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";

function resolvePath(cwd, targetPath) {
  return isAbsolute(targetPath) ? targetPath : resolve(cwd, targetPath);
}

export function parseExportArgs(argv) {
  const args = {
    summaryPath: "artifacts/agent-flow/summary.json",
    outPath: "",
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];

    if (token === "--summary") {
      args.summaryPath = argv[++i] || "";
      continue;
    }

    if (token === "--out") {
      args.outPath = argv[++i] || "";
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  if (!args.summaryPath.trim()) {
    throw new Error("--summary must not be empty");
  }

  return args;
}

function readSummary(summaryPath) {
  let raw = "";
  try {
    raw = readFileSync(summaryPath, "utf8");
  } catch {
    throw new Error(`Cannot read summary file: ${summaryPath}`);
  }

  let summary;
  try {
    summary = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid summary JSON: ${String(error?.message || error)}`);
  }

  return summary;
}

function durationMs(startedAt, finishedAt) {
  const start = Date.parse(startedAt || "");
  const end = Date.parse(finishedAt || "");
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, end - start);
}

function stageStats(iterations, stageName) {
  const records = iterations.map((it) => it?.[stageName]).filter(Boolean);
  return {
    runs: records.length,
    ok: records.filter((r) => !!r.ok).length,
    failures: records.filter((r) => !r.ok).length,
    timeouts: records.filter((r) => !!r.timedOut).length,
    durationMs: records.reduce((acc, r) => acc + (Number(r.durationMs) || 0), 0),
  };
}

export function normalizeSummary(summary, summaryPath) {
  const iterations = Array.isArray(summary?.iterations) ? summary.iterations : [];

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: {
      summaryPath,
      configPath: summary?.configPath || null,
      outDir: summary?.outDir || null,
    },
    result: {
      converged: !!summary?.converged,
      stopReason: summary?.stopReason || "unknown",
      finalIteration: Number(summary?.finalIteration) || iterations.length,
      iterations: iterations.length,
    },
    timing: {
      startedAt: summary?.startedAt || null,
      finishedAt: summary?.finishedAt || null,
      durationMs: durationMs(summary?.startedAt, summary?.finishedAt),
    },
    stages: {
      gate: stageStats(iterations, "gate"),
      fix: stageStats(iterations, "fix"),
    },
  };
}

export function exportSummaryReport({ cwd = process.cwd(), summaryPath, outPath = "" } = {}) {
  const resolvedSummaryPath = resolvePath(cwd, summaryPath);
  const summary = readSummary(resolvedSummaryPath);
  const report = normalizeSummary(summary, resolvedSummaryPath);
  const payload = `${JSON.stringify(report, null, 2)}\n`;

  if (outPath && outPath.trim()) {
    const resolvedOutPath = resolvePath(cwd, outPath);
    mkdirSync(dirname(resolvedOutPath), { recursive: true });
    writeFileSync(resolvedOutPath, payload, "utf8");
    return {
      report,
      outputPath: resolvedOutPath,
      payload,
    };
  }

  return {
    report,
    outputPath: null,
    payload,
  };
}
