import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { loadEnvLocal } from "@/lib/env";
import { concurrencyBlocker, jobDir, jobKind, maxConcurrentJobs, readJob, updateJob } from "@/lib/jobs";
import { spawnJobProcess, startQueuedReels } from "@/lib/spawn-job";

export const dynamic = "force-dynamic";

/** Başarısız işi yalnız kurgu adımından yeniden başlatır; MP3 yeniden üretilmez. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = readJob(id);
  if (!job) {
    return NextResponse.json({ error: "İş bulunamadı." }, { status: 404 });
  }
  if (job.status === "running" || job.status === "paused" || job.status === "queued") {
    return NextResponse.json({ error: "Bu iş zaten çalışıyor veya durdurulmuş; durdurulmuşsa Sürdür'ü kullan." }, { status: 409 });
  }
  if (jobKind(job) === "reel") {
    // Reel kaldığı yerden sürer (reel.json, ses ve hazır sahneler korunur); kulvar doluysa sıraya girer.
    updateJob(id, { status: "queued", error: undefined });
    startQueuedReels();
    return NextResponse.json({ job: readJob(id) });
  }
  const blocker = concurrencyBlocker(job.outputDir, maxConcurrentJobs(loadEnvLocal()));
  if (blocker) {
    return NextResponse.json({ error: blocker }, { status: 409 });
  }

  const hasAudio =
    fs.existsSync(path.join(jobDir(id), "voice.mp3")) &&
    fs.existsSync(path.join(jobDir(id), "alignment.json"));

  updateJob(id, { status: "running", step: hasAudio ? "edit" : "script", error: undefined });
  spawnJobProcess(id, hasAudio);

  return NextResponse.json({ job: readJob(id) });
}
