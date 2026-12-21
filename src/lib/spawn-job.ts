import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { PROJECT_ROOT } from "./env";
import { loadEnvLocal } from "./env";
import { JOBS_DIR, jobKind, listJobs, listRunningJobs, logPath, maxConcurrentReels, readJob, updateJob, jobDir } from "./jobs";

/**
 * run-job sürecini ayrık (detached) başlatır; API isteği render'ı beklemez.
 * stdout/stderr job.log'a akar.
 */
export function spawnJobProcess(jobId: string, fromEdit = false): number {
  fs.mkdirSync(jobDir(jobId), { recursive: true });
  const logFd = fs.openSync(logPath(jobId), "a");

  const tsxBin = path.join(PROJECT_ROOT, "node_modules", ".bin", "tsx");
  const isReel = jobKind(readJob(jobId) ?? {}) === "reel";
  const args = [path.join(PROJECT_ROOT, "scripts", isReel ? "run-reel.ts" : "run-job.ts"), jobId];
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

/** Sürecin grup kimliği (run-job, tsx tarafından ayrık grup lideri olarak başlatılır). */
function processGroupOf(pid: number): number | null {
  const res = spawnSync("ps", ["-o", "pgid=", "-p", String(pid)], { encoding: "utf8" });
  const pgid = Number(res.stdout.trim());
  return Number.isInteger(pgid) && pgid > 1 ? pgid : null;
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signalGroup(pid: number, sig: NodeJS.Signals): void {
  const pgid = processGroupOf(pid);
  try {
    if (pgid) process.kill(-pgid, sig);
    else process.kill(pid, sig);
  } catch {
    // zaten kapanmış
  }
}

function jobLog(jobId: string, line: string): void {
  fs.appendFileSync(logPath(jobId), `[${new Date().toLocaleTimeString("tr-TR", { hour12: false })}] ${line}\n`);
}

/** İşi tüm alt süreçleriyle dondurur (SIGSTOP); ilerleme kaybolmaz. */
export function pauseJobProcess(jobId: string, pid: number | undefined): void {
  if (!pid || !alive(pid)) throw new Error("İşin süreci bulunamadı.");
  signalGroup(pid, "SIGSTOP");
  updateJob(jobId, { status: "paused" });
  jobLog(jobId, "İş durduruldu (kaldığı yerde bekliyor).");
}

/** Durdurulmuş işi kaldığı yerden sürdürür (SIGCONT). */
export function continueJobProcess(jobId: string, pid: number | undefined): void {
  if (!pid || !alive(pid)) throw new Error("İşin süreci bulunamadı.");
  updateJob(jobId, { status: "running" });
  signalGroup(pid, "SIGCONT");
  jobLog(jobId, "İş kaldığı yerden sürdürülüyor.");
}

/**
 * Çalışan veya durdurulmuş işi tüm alt süreçleriyle (Claude, render kulvarları,
 * ffmpeg) sonlandırır. Önce SIGTERM (puppeteer Chrome'u kapatır), 4 sn sonra
 * kalanlara SIGKILL. İş "failed" olur; "Devam et" ile kaldığı yerden sürdürülebilir.
 */
export function cancelJobProcess(jobId: string, pid: number | undefined): void {
  updateJob(jobId, { status: "failed", error: "Kullanıcı iptal etti." });
  jobLog(jobId, "İş kullanıcı tarafından iptal edildi.");
  if (!pid || !alive(pid)) return;
  signalGroup(pid, "SIGTERM");
  // Durdurulmuş süreçler SIGTERM'i ancak uyanınca işler.
  signalGroup(pid, "SIGCONT");
  setTimeout(() => signalGroup(pid, "SIGKILL"), 4000).unref();
}

/**
 * Sıradaki ("queued") reel işlerini boş kulvar kadar başlatır (eski olan önce).
 * POST /api/jobs ve her reel işi bittiğinde çağrılır. Aynı anda iki çağrı fazla
 * iş başlatmasın diye kısa bir kilit dosyası kullanılır.
 */
export function startQueuedReels(): number {
  const lock = path.join(JOBS_DIR, ".reel-queue.lock");
  fs.mkdirSync(JOBS_DIR, { recursive: true });
  try {
    const st = fs.statSync(lock);
    if (Date.now() - st.mtimeMs > 30_000) fs.rmSync(lock, { force: true });
  } catch {
    // kilit yok
  }
  let fd: number;
  try {
    fd = fs.openSync(lock, "wx");
  } catch {
    return 0; // başka bir süreç dağıtıyor
  }
  try {
    const limit = maxConcurrentReels(loadEnvLocal());
    const running = listRunningJobs().filter((j) => jobKind(j) === "reel").length;
    const free = Math.max(0, limit - running);
    const queued = listJobs()
      .filter((j) => j.status === "queued" && jobKind(j) === "reel")
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
      .slice(0, free);
    for (const job of queued) spawnJobProcess(job.id);
    return queued.length;
  } finally {
    fs.closeSync(fd);
    fs.rmSync(lock, { force: true });
  }
}
