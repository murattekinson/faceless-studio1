import { NextResponse } from "next/server";
import { readJob } from "@/lib/jobs";
import { continueJobProcess } from "@/lib/spawn-job";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = readJob(id);
  if (!job) {
    return NextResponse.json({ error: "İş bulunamadı." }, { status: 404 });
  }
  if (job.status !== "paused") {
    return NextResponse.json({ error: "Bu iş durdurulmuş değil." }, { status: 409 });
  }
  try {
    continueJobProcess(id, job.pid);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 409 });
  }
  return NextResponse.json({ job: readJob(id) });
}
