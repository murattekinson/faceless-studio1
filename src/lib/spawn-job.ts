import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { PROJECT_ROOT } from "./env";
import { logPath, updateJob, jobDir } from "./jobs";

/**
 * run-job sürecini ayrık (detached) başlatır; API isteği render'ı beklemez.
 * stdout/stderr job.log'a akar.
 */
export function spawnJobProcess(jobId: string, fromEdit = false): number {
  fs.mkdirSync(jobDir(jobId), { recursive: true });
  const logFd = fs.openSync(logPath(jobId), "a");

  const tsxBin = path.join(PROJECT_ROOT, "node_modules", ".bin", "tsx");
  const args = [path.join(PROJECT_ROOT, "scripts", "run-job.ts"), jobId];
  if (fromEdit) args.push("--from=edit");

  const child = spawn(tsxBin, args, {
    cwd: PROJECT_ROOT,
    detached: true,
    stdio: ["ignore", logFd, logFd],
    env: process.env,
  });
  fs.closeSync(logFd);
  child.unref();

  const pid = child.pid ?? 0;
  updateJob(jobId, { status: "running", pid });
  return pid;
}
