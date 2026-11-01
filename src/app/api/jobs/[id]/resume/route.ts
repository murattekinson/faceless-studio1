import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { findRunningJob, jobDir, readJob, updateJob } from "@/lib/jobs";
import { spawnJobProcess } from "@/lib/spawn-job";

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
  if (job.status === "running") {
    return NextResponse.json({ error: "Bu iş zaten çalışıyor." }, { status: 409 });
  }
  const running = findRunningJob();
  if (running) {
    return NextResponse.json(
      { error: `Zaten çalışan bir iş var: ${running.topic}.` },
      { status: 409 }
    );
  }

  const hasAudio =
    fs.existsSync(path.join(jobDir(id), "voice.mp3")) &&
    fs.existsSync(path.join(jobDir(id), "alignment.json"));

  updateJob(id, { status: "running", step: hasAudio ? "edit" : "script", error: undefined });
  spawnJobProcess(id, hasAudio);

  return NextResponse.json({ job: readJob(id) });
}
