/**
 * Tek bir üretim işini baştan sona yürütür. Next API'sinden ayrık (detached)
 * süreç olarak başlatılır; log'u data/jobs/<id>/job.log dosyasına akar.
 *
 * Kullanım:
 *   tsx scripts/run-job.ts <jobId>            # baştan
 *   tsx scripts/run-job.ts <jobId> --from=edit # yalnız kurgu adımı
 */
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";
import { loadEnvLocal, PROJECT_ROOT } from "../src/lib/env";
import { ECONOMY_EDIT_MODEL, ECONOMY_MAX_SCENE_SEC, economyEnabled, reelsEnabled, voiceIdForChannel } from "../src/lib/channels";
import { jobDir, logPath, readJob, updateJob } from "../src/lib/jobs";
import { synthesize, measureDuration } from "../src/lib/elevenlabs";
import { runClaudeWithRetry as runClaude, scriptPrompt, scriptFixPrompt, scenesPrompt, scenesFixPrompt, notesPrompt } from "../src/lib/claude";
import {
  CONTRACT_PATH,
  dumpAndCheck,
  formatChapters,
  prepareEdit,
  renderAll,
  saveTemplateIfMissing,
  skillExcerpt,
} from "../src/lib/edit-pipeline";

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
  // Paralel işler aynı bağlantıyı kullanır: doğruysa dokunma, değilse
  // geçici adla oluşturup atomik rename ile değiştir (çalışan işi kırmaz).
  try {
    if (fs.readlinkSync(link) === ffmpegStatic) return { ffmpegPath: ffmpegStatic, binDir };
  } catch {
    // bağlantı yok ya da düz dosya
  }
  const tmp = `${link}.${process.pid}.tmp`;
  try {
    fs.rmSync(tmp, { force: true });
    try {
      fs.symlinkSync(ffmpegStatic, tmp);
    } catch {
      fs.copyFileSync(ffmpegStatic, tmp);
      fs.chmodSync(tmp, 0o755);
    }
    fs.renameSync(tmp, link);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    if (!fs.existsSync(link)) throw err;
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
function validateDelivery(outputDir: string, reelsOn = true): string[] {
  const missing: string[] = [];
  const topMp4s = fs.existsSync(outputDir)
    ? fs.readdirSync(outputDir).filter((f) => f.toLowerCase().endsWith(".mp4"))
    : [];
  if (!topMp4s.length) missing.push("uzun video MP4");

  const reelsDir = path.join(outputDir, "Reels");
  const reels = fs.existsSync(reelsDir)
    ? fs.readdirSync(reelsDir).filter((f) => f.toLowerCase().endsWith(".mp4"))
    : [];
  if (reelsOn && reels.length < 4) missing.push(`4 reel (bulunan: ${reels.length})`);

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
    const scriptSession = randomUUID();
    await runClaude({
      ...claudeCommon,
      sessionId: scriptSession,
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
        sessionId: scriptSession,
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

  // 3) Kurgu — Claude yalnız yaratıcı kısmı yazar; render/miks/teslim runner'da.
  updateJob(jobId, { step: "edit" });
  fs.mkdirSync(job!.outputDir, { recursive: true });
  const { editDir, fromTemplate } = prepareEdit({
    jobDir: dir,
    channel: job!.channel,
    topic: job!.topic,
    durationSec: measureDuration(ffmpegPath, mp3Path),
    log,
  });
  const toolEnv = { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ""}` };

  // 3a) Sahneler (Claude). Devam modunda dosyalar geçerliyse atlanır.
  const reelsOn = reelsEnabled(job!.channel);
  const eco = economyEnabled(job!.channel);
  const editModel = eco ? ECONOMY_EDIT_MODEL : undefined;
  const maxScene = eco ? ECONOMY_MAX_SCENE_SEC : 6;
  if (eco) log(`Ekonomi modu: kurgu ${ECONOMY_EDIT_MODEL} ile, sahneler 6–${ECONOMY_MAX_SCENE_SEC} sn, tek tur kontrol.`);
  let check = fromEdit ? await dumpAndCheck(editDir, toolEnv, reelsOn, maxScene) : null;
  if (check && !check.problems.length) {
    log("Sahneler mevcut ve kontrolden geçiyor; Claude adımı atlandı.");
  } else {
    log("Kurgu 1/2: Claude sahneleri, reel seçimini ve thumbnail'leri yazıyor (render runner'da).");
    const scenesSession = randomUUID();
    await runClaude({
      ...claudeCommon,
      model: editModel,
      sessionId: scenesSession,
      prompt:
        scenesPrompt({
          channel: job!.channel,
          topic: job!.topic,
          jobDir: dir,
          editDir,
          fromTemplate,
          contractPath: CONTRACT_PATH,
        }) +
        (check && fs.existsSync(path.join(editDir, "scenes.js"))
          ? `\n\nDEVAM: Önceki oturum scenes.js ve diğer dosyaları büyük ölçüde yazdı; baştan yazma. Eksikleri tamamla ve şu sorunları düzelt:\n- ${check.problems.join("\n- ")}`
          : ""),
    });
    check = await dumpAndCheck(editDir, toolEnv, reelsOn, maxScene);
    for (let round = 1; check.problems.length && round <= 2; round++) {
      log(`Sahne kontrolü geçmedi (tur ${round}):\n- ${check.problems.join("\n- ")}`);
      await runClaude({
        ...claudeCommon,
        model: editModel,
        sessionId: scenesSession,
        continueSession: true,
        prompt: scenesFixPrompt(check.problems),
      });
      check = await dumpAndCheck(editDir, toolEnv, reelsOn, maxScene);
    }
    const blocking = check.problems.filter((p) => !p.startsWith("6 sn'den uzun"));
    if (blocking.length) throw new Error(`Sahneler hazır değil: ${blocking.join(" | ")}`);
    if (check.problems.length) log(`Kalan uyarılar (devam ediliyor): ${check.problems.join(" | ")}`);
  }

  // 3b) Render, miks, önizleme, reels, thumbnail (token harcamaz)
  await renderAll({ editDir, jobDir: dir, outputDir: job!.outputDir, env: toolEnv, log, reels: reelsOn });

  // 3c) Yayın notları (Claude, küçük ayrı oturum)
  const chapters = formatChapters(check.chapters);
  fs.writeFileSync(path.join(editDir, "chapters.txt"), chapters);
  if (!fs.existsSync(path.join(job!.outputDir, "yayin-notlari.md"))) {
    log("Kurgu 2/2: Claude yayın notlarını yazıyor.");
    await runClaude({
      ...claudeCommon,
      model: editModel,
      sessionId: randomUUID(),
      prompt: notesPrompt({
        channel: job!.channel,
        topic: job!.topic,
        jobDir: dir,
        editDir,
        outputDir: job!.outputDir,
        skillNotes: skillExcerpt("notes", job!.channel),
        chapters,
      }),
    });
  }

  // 4) Teslim kontrolü
  updateJob(jobId, { step: "check" });
  const missing = validateDelivery(job!.outputDir, reelsOn);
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

  saveTemplateIfMissing(editDir, job!.channel, log);
  updateJob(jobId, { status: "done", step: "check" });
  log(`İş tamamlandı. Teslim klasörü: ${job!.outputDir}`);
}

// İptal: panel süreç grubuna SIGTERM gönderir; durum zaten "iptal" olarak yazıldı.
process.on("SIGTERM", () => process.exit(143));

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  if (readJob(jobId)?.error === "Kullanıcı iptal etti.") process.exit(143);
  log(`HATA: ${message}`);
  updateJob(jobId, { status: "failed", error: message });
  process.exit(1);
});
