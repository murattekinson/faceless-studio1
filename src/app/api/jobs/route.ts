import { NextResponse } from "next/server";
import fs from "node:fs";
import { loadEnvLocal } from "@/lib/env";
import { findCustomChannel, isValidChannel, voiceIdForChannel } from "@/lib/channels";
import {
  concurrencyBlocker,
  listJobs,
  maxConcurrentJobs,
  maxConcurrentReels,
  newJobId,
  outputDirForReel,
  readJob,
  outputDirForTopic,
  writeJob,
  jobDir,
  type Job,
} from "@/lib/jobs";
import { spawnJobProcess, startQueuedReels } from "@/lib/spawn-job";

export const dynamic = "force-dynamic";

export async function GET() {
  const env = loadEnvLocal();
  return NextResponse.json({
    jobs: listJobs(),
    maxConcurrent: maxConcurrentJobs(env),
    maxConcurrentReels: maxConcurrentReels(env),
  });
}

export async function POST(request: Request) {
  let body: { channel?: string; topic?: string; topics?: string[]; durationMinutes?: number; kind?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  if (body.kind === "reel") return createReels(body);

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

  const blocker = concurrencyBlocker(outputDirForTopic(topic), maxConcurrentJobs(env));
  if (blocker) {
    return NextResponse.json({ error: blocker }, { status: 409 });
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

/**
 * Reels: her satır bir konu, her konu bir iş. İşler "queued" olarak yazılır,
 * boş kulvar kadarı hemen başlar (MAX_CONCURRENT_REELS, varsayılan 5); kalanlar
 * biten işlerin ardından sırayla başlar.
 */
function createReels(body: { channel?: string; topic?: string; topics?: string[] }) {
  const channel = (body.channel ?? "").trim();
  if (!channel || !isValidChannel(channel)) {
    return NextResponse.json({ error: "Geçersiz kanal." }, { status: 400 });
  }
  const topics = [...(body.topics ?? []), body.topic ?? ""]
    .map((t) => String(t).trim())
    .filter((t) => t.length >= 3)
    .filter((t, i, arr) => arr.indexOf(t) === i);
  if (!topics.length) {
    return NextResponse.json({ error: "En az bir konu yaz (her satır bir reel)." }, { status: 400 });
  }
  if (topics.length > 60) {
    return NextResponse.json({ error: "Tek seferde en fazla 60 reel." }, { status: 400 });
  }

  const env = loadEnvLocal();
  const missing: string[] = [];
  if (!env.ELEVENLABS_API_KEY) missing.push("ELEVENLABS_API_KEY (ai33)");
  if (!voiceIdForChannel(env, channel)) missing.push("ses kimliği (kanal voiceId veya ELEVENLABS_VOICE_ID)");
  if (!env.PEXELS_API_KEY && !env.PIXABAY_API_KEY) missing.push("PEXELS_API_KEY");
  if (missing.length) {
    return NextResponse.json({ error: `.env.local içinde eksik: ${missing.join(", ")}.` }, { status: 400 });
  }

  const custom = findCustomChannel(channel);
  const channelName = custom?.name ?? channel;
  const created: Job[] = [];
  const base = Date.now();
  topics.forEach((topic, i) => {
    let id = newJobId(topic);
    for (let n = 2; readJob(id); n++) id = `${newJobId(topic)}-${n}`;
    // Sıra korunsun: her işe ms farkıyla createdAt.
    const at = new Date(base + i).toISOString();
    const job: Job = {
      id,
      kind: "reel",
      channel,
      topic,
      durationMinutes: 1,
      step: "script",
      status: "queued",
      createdAt: at,
      updatedAt: at,
      outputDir: outputDirForReel(channelName, topic, custom?.reelsOutputDir),
    };
    fs.mkdirSync(jobDir(id), { recursive: true });
    writeJob(job);
    created.push(job);
  });
  const started = startQueuedReels();
  return NextResponse.json({ jobs: created, started });
}
