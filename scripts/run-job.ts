/**
 * Tek bir üretim işini baştan sona yürütür. Next API'sinden ayrık (detached)
 * süreç olarak başlatılır; log'u data/jobs/<id>/job.log dosyasına akar.
 *
 * Kullanım:
 *   tsx scripts/run-job.ts <jobId>            # baştan
 *   tsx scripts/run-job.ts <jobId> --from=edit # yalnız kurgu adımı
 */
import fs from "node:fs";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";
import { loadEnvLocal, PROJECT_ROOT } from "../src/lib/env";
import { voiceIdForChannel } from "../src/lib/channels";
import { jobDir, logPath, readJob, updateJob } from "../src/lib/jobs";
import { synthesize } from "../src/lib/elevenlabs";
import { runClaude, scriptPrompt, scriptFixPrompt, editPrompt } from "../src/lib/claude";

const jobId = process.argv[2];
const fromEdit = process.argv.includes("--from=edit");

if (!jobId) {
  console.error("Kullanım: tsx scripts/run-job.ts <jobId> [--from=edit]");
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

/** ffmpeg-static ikilisini "ffmpeg" adıyla PATH'e eklenebilir bir klasöre bağlar. */
function ensureFfmpeg(): { ffmpegPath: string; binDir: string } {
  if (!ffmpegStatic) throw new Error("ffmpeg-static ikilisi bulunamadı (npm install çalıştı mı?).");
  const binDir = path.join(PROJECT_ROOT, "data", "bin");
  fs.mkdirSync(binDir, { recursive: true });
  const link = path.join(binDir, "ffmpeg");
  try {
    if (fs.existsSync(link)) fs.unlinkSync(link);
    fs.symlinkSync(ffmpegStatic, link);
  } catch {
    fs.copyFileSync(ffmpegStatic, link);
    fs.chmodSync(link, 0o755);
  }
  return { ffmpegPath: ffmpegStatic, binDir };
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Script çıktısını kontrol eder; sorun listesi döndürür (boşsa geçti). */
function validateScript(targetWords: number): string[] {
  const problems: string[] = [];
  const voPath = path.join(dir, "voiceover.txt");
  const smPath = path.join(dir, "script.md");

  if (!fs.existsSync(smPath)) problems.push(`script.md yazılmamış (${smPath}).`);
  if (!fs.existsSync(voPath)) {
    problems.push(`voiceover.txt yazılmamış (${voPath}).`);
    return problems;
  }

  const vo = fs.readFileSync(voPath, "utf8");
  const words = countWords(vo);
  const lo = Math.round(targetWords * 0.6);
  const hi = Math.round(targetWords * 1.5);
  if (words < lo || words > hi) {
    problems.push(
      `voiceover.txt ${words} kelime; hedef ~${targetWords} (kabul aralığı ${lo}–${hi}). Hedefe uygun uzunlukta yaz.`
    );
  }
  if (/[*#\[\]<>]/.test(vo)) {
    problems.push("voiceover.txt içinde markdown/parantez/etiket karakterleri var; sadece düz seslendirme metni olmalı.");
  }

  if (fs.existsSync(smPath)) {
    const sm = fs.readFileSync(smPath, "utf8");
    const links = sm.match(/https?:\/\//g) ?? [];
    if (links.length < 5) {
      problems.push(`script.md içinde yalnız ${links.length} kaynak linki var; skill en az 5-8 bağımsız kaynak istiyor.`);
    }
  }
  return problems;
}

/** Teslim klasörünü kontrol eder; eksik listesi döndürür. */
function validateDelivery(outputDir: string): string[] {
  const missing: string[] = [];
  const topMp4s = fs.existsSync(outputDir)
    ? fs.readdirSync(outputDir).filter((f) => f.toLowerCase().endsWith(".mp4"))
    : [];
  if (!topMp4s.length) missing.push("uzun video MP4");

  const reelsDir = path.join(outputDir, "Reels");
  const reels = fs.existsSync(reelsDir)
    ? fs.readdirSync(reelsDir).filter((f) => f.toLowerCase().endsWith(".mp4"))
    : [];
  if (reels.length < 4) missing.push(`4 reel (bulunan: ${reels.length})`);

  if (!fs.existsSync(path.join(outputDir, "yayin-notlari.md"))) missing.push("yayin-notlari.md");
  return missing;
}

async function main(): Promise<void> {
  const env = loadEnvLocal();
  const knownClaude = path.join(process.env.HOME ?? "", ".local", "bin", "claude");
  const claudeBin = env.CLAUDE_BIN || (fs.existsSync(knownClaude) ? knownClaude : "claude");
  const { ffmpegPath, binDir } = ensureFfmpeg();

  updateJob(jobId, { status: "running", pid: process.pid, error: undefined });
  log(`İş başladı: ${job!.channel} / ${job!.topic} (${job!.durationMinutes} dk)${fromEdit ? " — kurgudan devam" : ""}`);

  const targetWords = Math.round(job!.durationMinutes * 150);
  const claudeCommon = {
    claudeBin,
    addDirs: [dir, job!.outputDir],
    extraPathDirs: [binDir],
    log,
  };

  // 1) Script
  const voiceoverPath = path.join(dir, "voiceover.txt");
  if (fromEdit && fs.existsSync(voiceoverPath)) {
    log("Script adımı atlandı (dosyalar mevcut).");
  } else {
    updateJob(jobId, { step: "script" });
    log("Script adımı: Claude araştırıyor ve yazıyor...");
    await runClaude({
      ...claudeCommon,
      prompt: scriptPrompt({
        channel: job!.channel,
        topic: job!.topic,
        durationMinutes: job!.durationMinutes,
        jobDir: dir,
      }),
    });
    let problems = validateScript(targetWords);
    if (problems.length) {
      log(`Script kontrolü geçmedi, bir düzeltme turu veriliyor:\n- ${problems.join("\n- ")}`);
      await runClaude({
        ...claudeCommon,
        prompt: scriptFixPrompt(problems),
        continueSession: true,
      });
      problems = validateScript(targetWords);
      if (problems.some((p) => p.includes("yazılmamış"))) {
        throw new Error(`Script üretilemedi: ${problems.join(" | ")}`);
      }
      if (problems.length) log(`Kalan uyarılar (devam ediliyor): ${problems.join(" | ")}`);
    }
    log(`Script hazır: ${countWords(fs.readFileSync(voiceoverPath, "utf8"))} kelime.`);
  }

  // 2) Ses + SRT
  const mp3Path = path.join(dir, "voice.mp3");
  if (fromEdit && fs.existsSync(mp3Path) && fs.existsSync(path.join(dir, "alignment.json"))) {
    log("Ses adımı atlandı (voice.mp3 mevcut; MP3 yeniden üretilmez).");
  } else {
    updateJob(jobId, { step: "tts" });
    const apiKey = env.ELEVENLABS_API_KEY;
    const voiceId = voiceIdForChannel(env, job!.channel);
    if (!apiKey) throw new Error("ELEVENLABS_API_KEY tanımlı değil (.env.local).");
    if (!voiceId) throw new Error("Ses kimliği yok: ELEVENLABS_VOICE_ID veya kanal bazlı değişkeni doldur (.env.local).");
    const narration = fs.readFileSync(voiceoverPath, "utf8");
    const result = await synthesize(
      {
        apiKey,
        voiceId,
        modelId: env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2",
        ffmpegPath,
        workDir: path.join(dir, "tts"),
        log,
      },
      narration
    );
    log(
      `Ses hazır: ${(result.totalDuration / 60).toFixed(1)} dk, ${result.wordCount} kelime hizalandı. ${result.mp3Path}`
    );
  }

  // 3) Kurgu
  updateJob(jobId, { step: "edit" });
  fs.mkdirSync(job!.outputDir, { recursive: true });
  log("Kurgu adımı: Claude videoyu, 4 reel'i, thumbnail'leri ve yayın notlarını üretiyor. Bu adım ~45-50 dk sürebilir.");
  await runClaude({
    ...claudeCommon,
    prompt: editPrompt({
      channel: job!.channel,
      topic: job!.topic,
      jobDir: dir,
      outputDir: job!.outputDir,
      ffmpegDir: binDir,
    }),
  });

  // 4) Teslim kontrolü
  updateJob(jobId, { step: "check" });
  const missing = validateDelivery(job!.outputDir);
  if (missing.length) {
    throw new Error(
      `Teslim eksik: ${missing.join(", ")}. Panelden "Devam et" ile yalnız kurgu adımını yeniden başlatabilirsin.`
    );
  }

  // Kaynak dosyaları teslim klasörüne kopyala.
  for (const f of ["script.md", "voice.mp3", "voice.srt", "alignment.json"]) {
    const src = path.join(dir, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(job!.outputDir, f));
  }

  updateJob(jobId, { status: "done", step: "check" });
  log(`İş tamamlandı. Teslim klasörü: ${job!.outputDir}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  log(`HATA: ${message}`);
  updateJob(jobId, { status: "failed", error: message });
  process.exit(1);
});
