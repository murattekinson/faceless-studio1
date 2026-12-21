/**
 * Tek bir reel işini yürütür (40–50 sn, dikey, stok video). run-job.ts'in
 * reels karşılığı; spawnJobProcess iş türü "reel" ise bunu başlatır.
 * Bittiğinde (başarılı ya da hatalı) sıradaki reel işlerini başlatır.
 *
 * Kullanım: tsx scripts/run-reel.ts <jobId>   (mevcut adımlar atlanır, kaldığı yerden sürer)
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpegStatic from "ffmpeg-static";
import { loadEnvLocal } from "../src/lib/env";
import { findCustomChannel, voiceIdForChannel } from "../src/lib/channels";
import { jobDir, logPath, readJob, updateJob } from "../src/lib/jobs";
import { measureDuration, synthesize, type WordTiming } from "../src/lib/elevenlabs";
import { runClaudeWithRetry } from "../src/lib/claude";
import { startQueuedReels } from "../src/lib/spawn-job";
import {
  DEFAULT_CTA,
  buildCoverAss,
  buildReelAss,
  composeReel,
  findClip,
  planSegments,
  planVoiceover,
  readReelPlan,
  buildQaSheet,
  reelQaPrompt,
  rejectClip,
  reelFixPrompt,
  reelScriptPrompt,
  renderSegment,
} from "../src/lib/reels";

const jobId = process.argv[2];
if (!jobId) {
  console.error("Kullanım: tsx scripts/run-reel.ts <jobId>");
  process.exit(2);
}
const job = readJob(jobId);
if (!job) {
  console.error(`İş bulunamadı: ${jobId}`);
  process.exit(2);
}

const dir = jobDir(jobId);
const logFile = logPath(jobId);

function log(line: string): void {
  const stamp = new Date().toLocaleTimeString("tr-TR", { hour12: false });
  fs.appendFileSync(logFile, `[${stamp}] ${line}\n`);
}

/** Konu, kanal adı vb. dosya adında güvenli olsun. */
function fileSafe(name: string): string {
  return name.replace(/[/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "reel";
}

async function main(): Promise<void> {
  const env = loadEnvLocal();
  if (!ffmpegStatic) throw new Error("ffmpeg-static ikilisi bulunamadı (npm install çalıştı mı?).");
  const ffmpegPath = ffmpegStatic;
  const knownClaude = path.join(process.env.HOME ?? "", ".local", "bin", "claude");
  const claudeBin = env.CLAUDE_BIN || (fs.existsSync(knownClaude) ? knownClaude : "claude");

  const channel = findCustomChannel(job!.channel);
  const channelName = channel?.name ?? job!.channel;
  const cta = (channel?.cta || env.REELS_CTA || DEFAULT_CTA).trim();

  updateJob(jobId, { status: "running", pid: process.pid, error: undefined });
  log(`Reel başladı: ${channelName} / ${job!.topic}`);

  // 1) Script → reel.json
  let { plan, problems } = readReelPlan(dir);
  if (plan) {
    log("Script adımı atlandı (reel.json mevcut).");
  } else {
    updateJob(jobId, { step: "script" });
    log("Script: Claude yazıyor...");
    const session = randomUUID();
    const common = { claudeBin, addDirs: [dir], extraPathDirs: [], log, sessionId: session };
    await runClaudeWithRetry({
      ...common,
      prompt: reelScriptPrompt({
        channelName,
        niche: channel?.niche ?? "",
        narrationStyle: channel?.narrationStyle ?? "",
        topic: job!.topic,
        jobDir: dir,
        cta,
      }),
    });
    ({ plan, problems } = readReelPlan(dir));
    for (let round = 1; !plan && round <= 2; round++) {
      log(`Script kontrolü geçmedi (tur ${round}):\n- ${problems.join("\n- ")}`);
      await runClaudeWithRetry({ ...common, continueSession: true, prompt: reelFixPrompt(problems, dir) });
      ({ plan, problems } = readReelPlan(dir));
    }
    if (!plan) throw new Error(`Script hazır değil: ${problems.join(" | ")}`);
  }
  const narration = `${planVoiceover(plan)} ${cta}`;
  fs.writeFileSync(path.join(dir, "voiceover.txt"), narration);
  log(`Script hazır: "${plan.title}", ${plan.shots.length} sahne.`);

  // 2) Ses (ai33) + kelime zamanları
  const mp3Path = path.join(dir, "voice.mp3");
  const alignPath = path.join(dir, "alignment.json");
  if (fs.existsSync(mp3Path) && fs.existsSync(alignPath)) {
    log("Ses adımı atlandı (voice.mp3 mevcut).");
  } else {
    updateJob(jobId, { step: "tts" });
    const apiKey = env.ELEVENLABS_API_KEY;
    const voiceId = voiceIdForChannel(env, job!.channel);
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY (ai33) tanımlı değil (.env.local).");
    if (!voiceId) throw new Error("Ses kimliği yok: kanalın voiceId'si ya da ELEVENLABS_VOICE_ID (.env.local).");
    const res = await synthesize(
      {
        apiKey,
        voiceId,
        modelId: env.REELS_MODEL_ID || env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2",
        ffmpegPath,
        workDir: path.join(dir, "tts"),
        log,
      },
      narration
    );
    log(`Ses hazır: ${res.totalDuration.toFixed(1)} sn, ${res.wordCount} kelime.`);
  }
  const words = (JSON.parse(fs.readFileSync(alignPath, "utf8")) as { words: WordTiming[] }).words;
  if (words.length < 10) throw new Error("Kelime zamanlaması alınamadı (alignment.json boş).");
  const voiceDur = measureDuration(ffmpegPath, mp3Path);
  const totalDur = voiceDur + 0.6;
  if (voiceDur > 62) log(`Uyarı: ses ${voiceDur.toFixed(1)} sn (hedef 40–50).`);

  // 3) Stok klipler + kurgu
  updateJob(jobId, { step: "edit" });
  const pexelsKey = env.PEXELS_API_KEY;
  const pixabayKey = env.PIXABAY_API_KEY;
  if (!pexelsKey && !pixabayKey) throw new Error("PEXELS_API_KEY (veya PIXABAY_API_KEY) .env.local içinde yok.");
  const editDir = path.join(dir, "edit");
  fs.mkdirSync(editDir, { recursive: true });

  const segments = planSegments(plan, words, cta, totalDur);
  const fallbackQueries = (env.REELS_FALLBACK_QUERIES || "happy woman morning,human body anatomy 3d,woman yoga morning,herbal tea cup")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const used = new Set<string>();
  const segFiles = segments.map((_, i) => path.join(editDir, `seg-${String(i).padStart(2, "0")}.mp4`));
  const clipsFile = path.join(editDir, "clips.json");
  const clips: Record<string, { key: string; subject: string }> = fs.existsSync(clipsFile)
    ? JSON.parse(fs.readFileSync(clipsFile, "utf8"))
    : {};
  Object.values(clips).forEach((c) => used.add(c.key));
  const stockOpts = {
    pexelsKey,
    pixabayKey,
    fallbackQueries,
    log,
    reuseGap: Number.parseInt(env.REELS_REUSE_GAP ?? "", 10) || 30,
    libraryFirst: env.REELS_LIBRARY_FIRST !== "false",
    ownClipsDir: channel?.ownClipsDir || env.REELS_OWN_CLIPS_DIR || undefined,
  };
  const makeSegment = async (i: number) => {
    const s = segments[i];
    const clip = await findClip(s.query, s.subject, s.end - s.start, used, stockOpts, s.kind);
    renderSegment({ ffmpegPath, clip, duration: s.end - s.start, out: segFiles[i], cwd: editDir, dim: s.cta });
    clips[i] = { key: `${clip.source}:${clip.id}`, subject: s.subject };
    fs.writeFileSync(clipsFile, JSON.stringify(clips, null, 2));
  };
  for (let i = 0; i < segments.length; i++) {
    if (!fs.existsSync(segFiles[i]) || !clips[i]) await makeSegment(i);
  }

  // Görsel kontrol: Claude kareye bakar, ana öğeyi göstermeyen sahneler yeni klip alır (en fazla 2 tur).
  if (env.REELS_VISUAL_QA !== "false") {
    for (let round = 1; round <= 2; round++) {
      const sheet = buildQaSheet({ ffmpegPath, editDir, segmentFiles: segFiles, durations: segments.map((s) => s.end - s.start) });
      const qaOut = path.join(editDir, `qa-${round}.json`);
      const sayFor = (i: number) => (i < plan.shots.length ? plan.shots[i].say : "CTA bölümü");
      await runClaudeWithRetry({
        claudeBin,
        addDirs: [dir],
        extraPathDirs: [],
        log,
        sessionId: randomUUID(),
        prompt: reelQaPrompt({
          sheet,
          out: qaOut,
          topic: job!.topic,
          subjects: segments.map((s, i) => ({ i, subject: s.subject, kind: s.kind, say: sayFor(i).slice(0, 90) })),
        }),
      });
      let bad: number[] = [];
      try {
        const qa = JSON.parse(fs.readFileSync(qaOut, "utf8")) as { bad?: number[]; notes?: Record<string, string> };
        bad = (qa.bad ?? []).filter((n) => Number.isInteger(n) && n >= 0 && n < segments.length);
        if (bad.length) log(`Görsel kontrol (tur ${round}): kötü sahneler ${bad.join(", ")} — ${JSON.stringify(qa.notes ?? {})}`);
      } catch {
        log("Görsel kontrol sonucu okunamadı; kontrol atlandı.");
        break;
      }
      if (!bad.length) {
        log(`Görsel kontrol (tur ${round}): tüm sahneler uygun.`);
        break;
      }
      for (const i of bad) {
        if (clips[i]) rejectClip(clips[i].key, segments[i].subject);
        await makeSegment(i);
      }
    }
  }
  log(`${segments.length} sahne hazır; altyazı ve ses ekleniyor...`);

  const ctaStart = segments[segments.length - 1].start;
  const outDir = job!.outputDir;
  const base = fileSafe(job!.topic);
  composeReel({
    ffmpegPath,
    editDir,
    segmentFiles: segFiles,
    voicePath: mp3Path,
    totalDur,
    ass: buildReelAss({ words, title: plan.title, totalDur, ctaStart, ctaCard: channel?.ctaCard || env.REELS_CTA_CARD || "Kaydet • Paylaş" }),
    coverAss: buildCoverAss(plan.title),
    outFile: path.join(outDir, `${base}.mp4`),
    coverFile: path.join(outDir, `${base} - kapak.jpg`),
  });

  // 4) Teslim
  updateJob(jobId, { step: "check" });
  fs.writeFileSync(path.join(outDir, "aciklama.txt"), plan.caption.trim() + "\n");
  fs.writeFileSync(path.join(outDir, "script.txt"), narration + "\n");
  const outFile = path.join(outDir, `${base}.mp4`);
  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 100_000) throw new Error("Reel MP4 üretilemedi.");
  updateJob(jobId, { status: "done", step: "check" });
  log(`Reel tamamlandı (${totalDur.toFixed(1)} sn): ${outFile}`);
}

process.on("SIGTERM", () => process.exit(143));

main()
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    if (readJob(jobId)?.error === "Kullanıcı iptal etti.") return;
    log(`HATA: ${message}`);
    updateJob(jobId, { status: "failed", error: message });
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      const n = startQueuedReels();
      if (n) log(`Sıradaki ${n} reel başlatıldı.`);
    } catch (err) {
      log(`Sıra başlatılamadı: ${(err as Error).message}`);
    }
  });
