import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

/** ai33 transcript JSON'undaki kelime kaydı (ElevenLabs Scribe biçimi). */
interface Ai33Word {
  text: string;
  start: number;
  end: number;
  type: string;
}

interface Ai33Task {
  status: string;
  progress?: number;
  error_message?: string;
  metadata?: {
    audio_url?: string | null;
    json_url?: string;
    transcript_status?: string;
  };
}

interface ChunkResult {
  file: string;
  text: string;
  /** Parça başına göre kelime zamanları. */
  words: WordTiming[];
  /** Dosyanın gerçek süresi (ffmpeg ile ölçülür, kuyruk sessizliği dahil). */
  duration: number;
}

export interface TtsOptions {
  apiKey: string;
  voiceId: string;
  modelId: string;
  ffmpegPath: string;
  /** Ara dosyaların yazılacağı klasör. */
  workDir: string;
  log: (line: string) => void;
}

/**
 * Anlatımı paragraf sınırlarından ~2500 karakterlik parçalara böler.
 * Tek paragraf 2500'ü aşarsa cümle sınırından bölünür.
 */
export function chunkText(text: string, maxLen = 2500): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const p of paragraphs) {
    if (p.length <= maxLen) {
      units.push(p);
      continue;
    }
    // Paragraf çok uzun: cümle sınırlarından böl.
    let current = "";
    for (const sentence of p.split(/(?<=[.!?])\s+/)) {
      if (current && current.length + sentence.length + 1 > maxLen) {
        units.push(current);
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    if (current) units.push(current);
  }

  // Paragrafları 2500 sınırına kadar grupla (istek sayısını azaltır).
  const chunks: string[] = [];
  let current = "";
  for (const unit of units) {
    if (current && current.length + unit.length + 2 > maxLen) {
      chunks.push(current);
      current = unit;
    } else {
      current = current ? `${current}\n\n${unit}` : unit;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const AI33_BASE = "https://api.ai33.pro";
const VOICE_PREFIXES = ["elevenlabs_", "minimax_", "clone_", "edge_", "kokoro_", "vbee_", "fishaudio_"];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ai33 v3 ses kimliği ister: önek yoksa ElevenLabs sesi kabul edilir. */
function ai33VoiceId(voiceId: string): string {
  return VOICE_PREFIXES.some((p) => voiceId.startsWith(p)) ? voiceId : `elevenlabs_${voiceId}`;
}

/** ai33 yanıtlarında hata HTTP 200 ile de gelebilir; success alanını kontrol eder. */
async function ai33Json<T>(res: Response): Promise<T> {
  const raw = await res.text();
  let data: { success?: boolean; message?: string } & Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Object.assign(new Error(`HTTP ${res.status}: ${raw.slice(0, 500)}`), { status: res.status });
  }
  if (!res.ok || data.success === false) {
    throw Object.assign(new Error(`HTTP ${res.status}: ${raw.slice(0, 500)}`), { status: res.status });
  }
  return data as T;
}

async function download(url: string, file: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`İndirme başarısız (HTTP ${res.status}): ${url}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/** Görev bitene kadar /v3/task/{id} sorgular (ses + transcript hazır olunca döner). */
async function waitForTask(opts: TtsOptions, taskId: string, index: number): Promise<Ai33Task> {
  const deadline = Date.now() + 15 * 60 * 1000;
  let lastProgress = -1;
  while (Date.now() < deadline) {
    await sleep(3000);
    const res = await fetch(`${AI33_BASE}/v3/task/${taskId}`, {
      headers: { "xi-api-key": opts.apiKey },
    });
    if (!res.ok && res.status >= 500) continue;
    const { data } = await ai33Json<{ data: Ai33Task }>(res);
    if (data.status === "error" || data.status === "failed") {
      throw new Error(`ai33 görevi başarısız (parça ${index + 1}): ${data.error_message || data.status}`);
    }
    const transcript = data.metadata?.transcript_status;
    if (transcript === "failed" || transcript === "error") {
      throw new Error(`ai33 transcript üretilemedi (parça ${index + 1}).`);
    }
    if (data.status === "done" && data.metadata?.audio_url && data.metadata.json_url) return data;
    if (data.progress !== undefined && data.progress !== lastProgress) {
      lastProgress = data.progress;
      opts.log(`ai33 parça ${index + 1}: %${data.progress}`);
    }
  }
  throw new Error(`ai33 görevi zaman aşımına uğradı (parça ${index + 1}, task ${taskId}).`);
}

async function requestChunk(opts: TtsOptions, text: string, index: number): Promise<ChunkResult> {
  const form = new FormData();
  form.append("text", text);
  form.append("voice_id", ai33VoiceId(opts.voiceId));
  form.append("model_id", opts.modelId);
  form.append("with_transcript", "true");

  let lastError = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${AI33_BASE}/v3/text-to-speech`, {
        method: "POST",
        headers: { "xi-api-key": opts.apiKey },
        body: form,
      });
      const { task_id } = await ai33Json<{ task_id: string }>(res);
      opts.log(`ai33 parça ${index + 1} görevi: ${task_id}`);
      const task = await waitForTask(opts, task_id, index);

      const base = path.join(opts.workDir, `chunk-${String(index).padStart(2, "0")}`);
      const file = `${base}.mp3`;
      await download(task.metadata!.audio_url!, file);
      await download(task.metadata!.json_url!, `${base}.json`);
      const transcript = JSON.parse(fs.readFileSync(`${base}.json`, "utf8")) as { words: Ai33Word[] }[];
      const words = transcript
        .flatMap((t) => t.words)
        .filter((w) => w.type === "word" && w.text.trim())
        .map((w) => ({ word: w.text.trim(), start: w.start, end: w.end }));

      const duration = measureDuration(opts.ffmpegPath, file);
      return { file, text, words, duration };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number }).status;
      opts.log(`ai33 parça ${index + 1} denemesi ${attempt} başarısız: ${lastError}`);
      // 429 (limit) dışındaki 4xx hataları tekrarla düzelmez.
      if (status && status >= 400 && status < 500 && status !== 429) break;
      await sleep(attempt * 5000);
    }
  }
  throw new Error(`ai33 TTS isteği başarısız (parça ${index + 1}): ${lastError}`);
}

/** MP3 süresini ffmpeg stderr'indeki son time= değerinden okur. */
export function measureDuration(ffmpegPath: string, file: string): number {
  const res = spawnSync(ffmpegPath, ["-i", file, "-f", "null", "-"], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  const out = `${res.stdout}\n${res.stderr}`;
  const matches = [...out.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  if (!matches.length) throw new Error(`Süre okunamadı: ${file}`);
  const m = matches[matches.length - 1];
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function formatSrtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rest = ms % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(rest, 3)}`;
}

/** Kelimeleri cümle sonu / uzunluk sınırına göre SRT satırlarına böler. */
export function buildSrt(words: WordTiming[]): string {
  const cues: { start: number; end: number; text: string }[] = [];
  let group: WordTiming[] = [];

  const flush = () => {
    if (!group.length) return;
    cues.push({
      start: group[0].start,
      end: group[group.length - 1].end,
      text: group.map((w) => w.word).join(" "),
    });
    group = [];
  };

  for (const w of words) {
    group.push(w);
    const text = group.map((g) => g.word).join(" ");
    const sentenceEnd = /[.!?]["')\]]?$/.test(w.word);
    if (sentenceEnd || text.length >= 72 || group.length >= 12) flush();
  }
  flush();

  return cues
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`
    )
    .join("\n");
}

export interface TtsResult {
  mp3Path: string;
  srtPath: string;
  alignmentPath: string;
  totalDuration: number;
  wordCount: number;
}

/**
 * Anlatımı seslendirir: parçalara böler, her parçayı ai33 v3 ile (transcript dahil) alır,
 * ffmpeg concat ile tek MP3 yapar, kelime hizasını ve SRT'yi yazar.
 */
export async function synthesize(opts: TtsOptions, narration: string): Promise<TtsResult> {
  fs.mkdirSync(opts.workDir, { recursive: true });
  const chunks = chunkText(narration);
  opts.log(`Ses: ${chunks.length} parça, toplam ${narration.length} karakter.`);

  const results: ChunkResult[] = [];
  for (let i = 0; i < chunks.length; i++) {
    opts.log(`Ses parçası ${i + 1}/${chunks.length} üretiliyor...`);
    results.push(
      await requestChunk(opts, chunks[i], i)
    );
  }

  // Gerçek dosya sürelerinden ofsetler.
  const words: WordTiming[] = [];
  let offset = 0;
  for (const r of results) {
    words.push(...r.words.map((w) => ({ ...w, start: w.start + offset, end: w.end + offset })));
    offset += r.duration;
  }

  // Concat.
  const listFile = path.join(opts.workDir, "concat.txt");
  fs.writeFileSync(
    listFile,
    results.map((r) => `file '${r.file.replace(/'/g, "'\\''")}'`).join("\n")
  );
  const mp3Path = path.join(opts.workDir, "..", "voice.mp3");
  const concat = spawnSync(
    opts.ffmpegPath,
    ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", mp3Path],
    { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
  );
  if (concat.status !== 0) {
    throw new Error(`ffmpeg concat başarısız: ${concat.stderr.slice(-800)}`);
  }

  const srtPath = path.join(opts.workDir, "..", "voice.srt");
  fs.writeFileSync(srtPath, buildSrt(words));

  const alignmentPath = path.join(opts.workDir, "..", "alignment.json");
  fs.writeFileSync(
    alignmentPath,
    JSON.stringify(
      {
        note: "Kelime zamanları ai33 transcript'inden; saniye cinsinden, voice.mp3'e göre.",
        words,
      },
      null,
      2
    )
  );

  return {
    mp3Path: path.resolve(mp3Path),
    srtPath: path.resolve(srtPath),
    alignmentPath: path.resolve(alignmentPath),
    totalDuration: offset,
    wordCount: words.length,
  };
}
