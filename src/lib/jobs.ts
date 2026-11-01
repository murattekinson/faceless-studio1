import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "./env";

export type JobStep = "script" | "tts" | "edit" | "check";
export type JobStatus = "running" | "done" | "failed";

export interface Job {
  id: string;
  /** Yerleşik kanal adı ("machineink", "Scamrupt", "What If") veya özel kanal id'si. */
  channel: string;
  topic: string;
  /** Hedef süre, dakika. */
  durationMinutes: number;
  step: JobStep;
  status: JobStatus;
  error?: string;
  createdAt: string;
  updatedAt: string;
  /** Masaüstündeki teslim klasörü. */
  outputDir: string;
  /** run-job sürecinin PID'i. */
  pid?: number;
}

export const JOBS_DIR = path.join(PROJECT_ROOT, "data", "jobs");

export function jobDir(id: string): string {
  return path.join(JOBS_DIR, id);
}

export function statusPath(id: string): string {
  return path.join(jobDir(id), "status.json");
}

export function logPath(id: string): string {
  return path.join(jobDir(id), "job.log");
}

export function readJob(id: string): Job | null {
  try {
    return JSON.parse(fs.readFileSync(statusPath(id), "utf8")) as Job;
  } catch {
    return null;
  }
}

export function writeJob(job: Job): void {
  job.updatedAt = new Date().toISOString();
  fs.mkdirSync(jobDir(job.id), { recursive: true });
  const tmp = statusPath(job.id) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(job, null, 2));
  fs.renameSync(tmp, statusPath(job.id));
}

export function updateJob(id: string, patch: Partial<Job>): Job | null {
  const job = readJob(id);
  if (!job) return null;
  Object.assign(job, patch);
  writeJob(job);
  return job;
}

export function listJobs(): Job[] {
  if (!fs.existsSync(JOBS_DIR)) return [];
  const jobs: Job[] = [];
  for (const entry of fs.readdirSync(JOBS_DIR)) {
    const job = readJob(entry);
    if (job) jobs.push(job);
  }
  jobs.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return jobs;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * "running" görünen ama süreci ölmüş işleri failed'a çeker,
 * gerçekten çalışan işi döndürür. Aynı anda tek iş kuralı buna dayanır.
 */
export function findRunningJob(): Job | null {
  for (const job of listJobs()) {
    if (job.status !== "running") continue;
    if (job.pid && pidAlive(job.pid)) return job;
    updateJob(job.id, {
      status: "failed",
      error: job.error ?? "Süreç beklenmedik şekilde sonlandı (bilgisayar uykuya geçmiş veya süreç öldürülmüş olabilir).",
    });
  }
  return null;
}

export function newJobId(topic: string): string {
  const slug = topic
    .toLowerCase()
    .replace(/[^a-z0-9ğüşöçı]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
  return `${stamp}-${slug || "video"}`;
}

/** Masaüstü teslim klasörü; skill'deki kurala uyar. */
export function outputDirForTopic(topic: string): string {
  const home = process.env.HOME || "/Users/tekin";
  const clean = topic.replace(/[/\\:]+/g, " ").trim().slice(0, 80);
  return path.join(home, "Desktop", `Faceless YouTube - ${clean}`);
}
