import { spawn } from "node:child_process";

export function runShell(command, { cwd, timeoutMs, env = {} }) {
  return new Promise((resolve) => {
    const startedMs = Date.now();
    const child = spawn("bash", ["-lc", command], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2500).unref();
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text);
    });

    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });

    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      resolve({
        code: code ?? (timedOut ? 124 : 1),
        signal: signal ?? null,
        timedOut,
        durationMs: Date.now() - startedMs,
        stdout,
        stderr,
      });
    });
  });
}
