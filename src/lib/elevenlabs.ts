import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

interface ElevenAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

interface ChunkResult {
  file: string;
  text: string;
  alignment: ElevenAlignment;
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

async function requestChunk(
  opts: TtsOptions,
  text: string,
  previousText: string | undefined,
  nextText: string | undefined,
  index: number
): Promise<ChunkResult> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${opts.voiceId}/with-timestamps?output_format=mp3_44100_128`;
  const body: Record<string, unknown> = { text, model_id: opts.modelId };
  if (previousText) body.previous_text = previousText;
  if (nextText) body.next_text = nextText;

  let lastError = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "xi-api-key": opts.apiKey, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        audio_base64: string;
        alignment: ElevenAlignment;
      };
      const file = path.join(opts.workDir, `chunk-${String(index).padStart(2, "0")}.mp3`);
      fs.writeFileSync(file, Buffer.from(data.audio_base64, "base64"));
      const duration = measureDuration(opts.ffmpegPath, file);
      return { file, text, alignment: data.alignment, duration };
    }
    lastError = `HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`;
    opts.log(`ElevenLabs parça ${index + 1} denemesi ${attempt} başarısız: ${lastError}`);
    // 429 (limit) dışındaki 4xx hataları tekrarla düzelmez.
    if (res.status >= 400 && res.status < 500 && res.status !== 429) break;
    await new Promise((r) => setTimeout(r, attempt * 5000));
  }
  throw new Error(`ElevenLabs isteği başarısız (parça ${index + 1}): ${lastError}`);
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

/** Karakter hizasından kelime zamanlarını çıkarır; offset parça başlangıcıdır. */
function wordsFromAlignment(alignment: ElevenAlignment, offset: number): WordTiming[] {
  const words: WordTiming[] = [];
  let word = "";
  let start = 0;
  let end = 0;
  const chars = alignment.characters;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (word) {
        words.push({ word, start: offset + start, end: offset + end });
        word = "";
      }
      continue;
    }
    if (!word) start = alignment.character_start_times_seconds[i];
    word += ch;
    end = alignment.character_end_times_seconds[i];
  }
  if (word) words.push({ word, start: offset + start, end: offset + end });
  return words;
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
 * Anlatımı seslendirir: parçalara böler, her parçayı with-timestamps ile alır,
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
      await requestChunk(
        opts,
        chunks[i],
        chunks[i - 1]?.slice(-500),
        chunks[i + 1]?.slice(0, 500),
        i
      )
    );
  }

  // Gerçek dosya sürelerinden ofsetler.
  const words: WordTiming[] = [];
  let offset = 0;
  for (const r of results) {
    words.push(...wordsFromAlignment(r.alignment, offset));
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
        note: "Kelime zamanları ElevenLabs karakter hizasından; saniye cinsinden, voice.mp3'e göre.",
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
