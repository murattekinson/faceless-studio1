import { NextResponse } from "next/server";
import { jobKind, readJob, updateJob } from "@/lib/jobs";
import { cancelJobProcess, startQueuedReels } from "@/lib/spawn-job";

export const dynamic = "force-dynamic";

/** Çalışan işi alt süreçleriyle birlikte durdurur. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = readJob(id);
  if (!job) {
    return NextResponse.json({ error: "İş bulunamadı." }, { status: 404 });
  }
  if (job.status === "queued") {
    updateJob(id, { status: "failed", error: "Kullanıcı iptal etti." });
    return NextResponse.json({ job: readJob(id) });
  }
  if (job.status !== "running" && job.status !== "paused") {
    return NextResponse.json({ error: "Bu iş zaten çalışmıyor." }, { status: 409 });
  }
  cancelJobProcess(id, job.pid);
  if (jobKind(job) === "reel") startQueuedReels();
  return NextResponse.json({ job: readJob(id) });
}
