import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { listRunningJobs, jobDir, logPath, readJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

const LOG_TAIL_CHARS = 20_000;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Ölü süreçleri failed'a çeker (yan etki).
  listRunningJobs();

  const job = readJob(id);
  if (!job) {
    return NextResponse.json({ error: "İş bulunamadı." }, { status: 404 });
  }

  let log = "";
  try {
    const full = fs.readFileSync(logPath(id), "utf8");
    log = full.length > LOG_TAIL_CHARS ? `…\n${full.slice(-LOG_TAIL_CHARS)}` : full;
  } catch {
    // log henüz yok
  }

  let notes: string | null = null;
  if (job.status === "done") {
    try {
      notes = fs.readFileSync(path.join(job.outputDir, "yayin-notlari.md"), "utf8");
    } catch {
      // notlar bulunamadı
    }
  }

  const hasPreview = fs.existsSync(path.join(jobDir(id), "preview.mp4"));

  return NextResponse.json({ job, log, notes, hasPreview });
}
