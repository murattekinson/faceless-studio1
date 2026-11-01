import { NextResponse } from "next/server";
import fs from "node:fs";
import { loadEnvLocal } from "@/lib/env";
import { isValidChannel, voiceIdForChannel } from "@/lib/channels";
import {
  findRunningJob,
  listJobs,
  newJobId,
  outputDirForTopic,
  writeJob,
  jobDir,
  type Job,
} from "@/lib/jobs";
import { spawnJobProcess } from "@/lib/spawn-job";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ jobs: listJobs() });
}

export async function POST(request: Request) {
  let body: { channel?: string; topic?: string; durationMinutes?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const channel = (body.channel ?? "").trim();
  const topic = (body.topic ?? "").trim();
  const durationMinutes = Number(body.durationMinutes) || 10;

  if (!channel || !isValidChannel(channel)) {
    return NextResponse.json(
      { error: "Geçersiz kanal. Yerleşik bir kanal (machineink, Scamrupt, What If) veya kayıtlı özel kanal id'si seç." },
      { status: 400 }
    );
  }
  if (topic.length < 3) {
    return NextResponse.json({ error: "Konu yaz (en az 3 karakter)." }, { status: 400 });
  }
  if (durationMinutes < 1 || durationMinutes > 30) {
    return NextResponse.json({ error: "Süre 1-30 dakika arasında olmalı." }, { status: 400 });
  }

  // Anahtar kontrolü: iş başlatmadan söyle.
  const env = loadEnvLocal();
  if (!env.ELEVENLABS_API_KEY) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY eksik. Proje kökündeki .env.local dosyasına yaz (örnek: .env.example), sonra tekrar dene." },
      { status: 400 }
    );
  }
  if (!voiceIdForChannel(env, channel)) {
    return NextResponse.json(
      { error: "Ses kimliği eksik. .env.local içine ELEVENLABS_VOICE_ID (veya kanal bazlı değişkeni) yaz." },
      { status: 400 }
    );
  }

  const running = findRunningJob();
  if (running) {
    return NextResponse.json(
      { error: `Zaten çalışan bir iş var: ${running.topic}. Aynı anda tek iş çalışır.` },
      { status: 409 }
    );
  }

  const id = newJobId(topic);
  const now = new Date().toISOString();
  const job: Job = {
    id,
    channel,
    topic,
    durationMinutes,
    step: "script",
    status: "running",
    createdAt: now,
    updatedAt: now,
    outputDir: outputDirForTopic(topic),
  };
  fs.mkdirSync(jobDir(id), { recursive: true });
  writeJob(job);
  spawnJobProcess(id);

  return NextResponse.json({ job });
}
