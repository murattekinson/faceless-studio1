/**
 * Kurgu adımının mekanik kısmı: şablonu hazırlama, render, miks, önizleme,
 * reel, thumbnail ve teslim. Bunlar token harcamadan runner'da çalışır;
 * Claude yalnızca sahneleri / reel seçimini / thumbnail tasarımını yazar.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { PROJECT_ROOT } from "./env";
import { reelsEnabled } from "./channels";

export const TEMPLATES_DIR = path.join(PROJECT_ROOT, "templates");
export const CONTRACT_PATH = path.join(TEMPLATES_DIR, "CONTRACT.md");
const SKILL_PATH = path.join(PROJECT_ROOT, ".claude/skills/faceless-video-uretim/SKILL.md");

/** Şablona girip runner'ın kopyaladığı ortak dosyalar (videoya özel olmayanlar). */
const TEMPLATE_FILES = [
  "engine.js",
  "lib.js",
  "style.css",
  "index.html",
  "reel.html",
  "package.json",
  "package-lock.json",
  "pipeline.json",
  "tools",
];

const DEFAULT_DELIVER_ARGS = ["-c:v", "libx264", "-preset", "faster", "-crf", "25", "-tune", "film", "-vf", "hqdn3d=6:4:8:6"];
const DEFAULT_REEL_ARGS = ["-c:v", "libx264", "-preset", "medium", "-crf", "21", "-tune", "film", "-vf", "hqdn3d=6:4:8:6"];

type Log = (line: string) => void;

export function templateKey(channel: string): string {
  return channel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function templateDir(channel: string): string {
  return path.join(TEMPLATES_DIR, templateKey(channel));
}

export function hasTemplate(channel: string): boolean {
  return fs.existsSync(path.join(templateDir(channel), "engine.js"));
}

// ---------------------------------------------------------------- skill süzme

interface Section {
  title: string;
  body: string;
}

function splitSections(md: string, level: "##" | "###"): { head: string; sections: Section[] } {
  const re = new RegExp(`^${level} (.+)$`, "gm");
  const sections: Section[] = [];
  let head = md;
  let m: RegExpExecArray | null;
  const marks: { title: string; index: number }[] = [];
  while ((m = re.exec(md))) marks.push({ title: m[1].trim(), index: m.index });
  if (marks.length) head = md.slice(0, marks[0].index);
  marks.forEach((mk, i) => {
    sections.push({ title: mk.title, body: md.slice(mk.index, marks[i + 1]?.index ?? md.length) });
  });
  return { head, sections };
}

/**
 * Skill'in yalnız otomasyonda geçerli bölümlerini döndürür. Skill tek kaynak
 * olarak kalır; bulut-konteyner teslimi, tarayıcıyla fotoğraf indirme,
 * pocketsphinx/SRT hizalama, Python render betiği gibi otomasyonda
 * kullanılmayan kısımlar her turda bağlamda taşınmasın diye çıkarılır.
 */
export function skillExcerpt(kind: "edit" | "notes", channel: string): string {
  const md = fs.readFileSync(SKILL_PATH, "utf8");
  const { head, sections } = splitSections(md, "##");
  const isPixel = templateKey(channel) === "what-if";
  const keepEdit = [
    "Kanallar",
    "Nişler ve paletler",
    "Telif ve içerik kuralları",
    "Teknik pipeline",
    "Chapter başlıkları",
    "Uzun video motoru",
    "Dikey reels",
    "Thumbnail",
  ];
  if (isPixel) keepEdit.push("Piksel art nişi");
  if (!reelsEnabled(channel)) keepEdit.splice(keepEdit.indexOf("Dikey reels"), 1);
  const keepNotes = ["Kanallar", "Chapter başlıkları", "Yayın metinleri"];
  const keep = kind === "edit" ? keepEdit : keepNotes;

  const out: string[] = [kind === "edit" ? head.trim() : "# Faceless Video Üretimi — yayın metinleri"];
  for (const s of sections) {
    if (!keep.some((k) => s.title.startsWith(k))) continue;
    if (s.title.startsWith("Teknik pipeline")) {
      // Yalnız motor mimarisi ve ses tasarımı alt bölümleri gerekli.
      const sub = splitSections(s.body, "###");
      out.push(`## ${s.title}`);
      for (const ss of sub.sections) {
        if (ss.title.startsWith("Motor mimarisi") || ss.title.startsWith("Ses tasarımı")) out.push(ss.body.trim());
      }
      continue;
    }
    out.push(s.body.trim());
  }
  return out.join("\n\n") + "\n";
}

// ---------------------------------------------------------------- hazırlık

export interface PrepareOptions {
  jobDir: string;
  channel: string;
  topic: string;
  durationSec: number;
  log: Log;
}

/** edit/ klasörünü hazırlar; var olan (Claude'un yazdığı) dosyalara dokunmaz. */
export function prepareEdit(opts: PrepareOptions): { editDir: string; fromTemplate: boolean } {
  const editDir = path.join(opts.jobDir, "edit");
  fs.mkdirSync(editDir, { recursive: true });
  const tdir = templateDir(opts.channel);
  const fromTemplate = hasTemplate(opts.channel);
  // Şablonsuz kanalda araçlar ve paketler machineink şablonundan gelir
  // (motor sözleşmesi aynı; görsel dil Claude tarafından kanala göre yazılır).
  const src = fromTemplate ? tdir : path.join(TEMPLATES_DIR, "machineink");
  const files = fromTemplate ? TEMPLATE_FILES : ["tools", "package.json", "package-lock.json"];
  for (const f of files) {
    const from = path.join(src, f);
    const to = path.join(editDir, f);
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.cpSync(from, to, { recursive: true });
  }
  const nm = path.join(editDir, "node_modules");
  if (!fs.existsSync(nm) && fs.existsSync(path.join(src, "node_modules"))) {
    if (fromTemplate) fs.symlinkSync(path.join(src, "node_modules"), nm, "dir");
    // Şablonsuz kanalda Claude yeni font paketi kurabilir; şablonu kirletmemek için kopya.
    else fs.cpSync(path.join(src, "node_modules"), nm, { recursive: true, verbatimSymlinks: true });
  }
  if (fromTemplate && !fs.existsSync(path.join(editDir, "lib2.js"))) {
    fs.writeFileSync(path.join(editDir, "lib2.js"), "// Videoya özel çizim yardımcıları\n");
  }

  // words.js: alignment.json → motorun beklediği biçim.
  const alignment = JSON.parse(fs.readFileSync(path.join(opts.jobDir, "alignment.json"), "utf8")) as {
    words: { word: string; start: number; end: number }[];
  };
  const words = alignment.words.map((w) => ({ w: w.word, s: w.start, e: w.end }));
  fs.writeFileSync(
    path.join(editDir, "words.js"),
    `window.WORDS=${JSON.stringify(words)};window.DUR=${opts.durationSec.toFixed(2)};`
  );

  const jobJs = path.join(editDir, "job.js");
  if (!fs.existsSync(jobJs)) {
    const brand = opts.channel.toUpperCase();
    const job = { brand, kicker: `${brand} · ${opts.topic.toUpperCase()}`, intro: "", reelTag: "" };
    fs.writeFileSync(jobJs, `window.JOB=${JSON.stringify(job, null, 1)};\n`);
  }
  const photosJs = path.join(editDir, "photos.js");
  if (!fs.existsSync(photosJs)) fs.writeFileSync(photosJs, "window.PHOTOS={};\n");

  fs.writeFileSync(path.join(editDir, "SKILL.auto.md"), skillExcerpt("edit", opts.channel));
  opts.log(
    fromTemplate
      ? `Kurgu klasörü şablondan hazırlandı (${path.relative(PROJECT_ROOT, tdir)}).`
      : `"${opts.channel}" için şablon yok; motor bu videoda kurulacak ve başarılı teslimden sonra şablona kaydedilecek.`
  );
  return { editDir, fromTemplate };
}

// ---------------------------------------------------------------- komut çalıştırma

interface CmdOptions {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  /** Çıktının yazılacağı dosya (log'a yalnız hata halinde kuyruk düşer). */
  outFile: string;
}

function run(cmd: string, args: string[], opts: CmdOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(opts.outFile), { recursive: true });
    const fd = fs.openSync(opts.outFile, "w");
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env ?? process.env, stdio: ["ignore", fd, fd] });
    child.on("error", (err) => {
      fs.closeSync(fd);
      reject(err);
    });
    child.on("close", (code) => {
      fs.closeSync(fd);
      const out = fs.readFileSync(opts.outFile, "utf8");
      if (code === 0) resolve(out);
      else reject(new Error(`${path.basename(cmd)} ${args.slice(0, 2).join(" ")} ${code} koduyla çıktı:\n${out.slice(-1500)}`));
    });
  });
}

function newer(out: string, inputs: string[]): boolean {
  if (!fs.existsSync(out)) return false;
  const t = fs.statSync(out).mtimeMs;
  return inputs.every((i) => !fs.existsSync(i) || fs.statSync(i).mtimeMs <= t);
}

// ---------------------------------------------------------------- kontroller

export interface DumpResult {
  problems: string[];
  chapters: { title: string; t: number }[];
}

/** Sayfayı yükler, sfx.json'u üretir ve Claude'un düzeltmesi gereken sorunları döndürür. */
export async function dumpAndCheck(editDir: string, env: NodeJS.ProcessEnv, reels = true, maxSceneSec = 6): Promise<DumpResult> {
  const problems: string[] = [];
  const required = reels ? ["scenes.js", "reels.json", "thumbs.html", "index.html", "reel.html"] : ["scenes.js", "thumbs.html", "index.html"];
  for (const f of required) {
    if (!fs.existsSync(path.join(editDir, f))) problems.push(`${f} yok.`);
  }
  if (problems.length) return { problems, chapters: [] };

  try {
    await run("node", ["tools/dump.js"], { cwd: editDir, env, outFile: path.join(editDir, "logs", "dump.log") });
  } catch (err) {
    problems.push(`tools/dump.js başarısız: ${(err as Error).message.slice(0, 800)}`);
    return { problems, chapters: [] };
  }
  const d = JSON.parse(fs.readFileSync(path.join(editDir, "sfx.json"), "utf8")) as {
    diag?: { missing?: string[]; long?: unknown[]; scenes?: number };
    pageErrors?: string[];
    chapters?: { title: string; t: number }[];
  };
  if (d.pageErrors?.length) problems.push(`Sayfa hataları: ${d.pageErrors.slice(0, 5).join(" | ")}`);
  if (d.diag?.missing?.length) problems.push(`Bulunamayan ifadeler (DIAG.missing): ${d.diag.missing.join(" ; ")}`);
  if (d.diag?.long && maxSceneSec > 6) d.diag.long = (d.diag.long as [string, string, string][]).filter((x) => Number(x[1]) > maxSceneSec + 0.05);
  if (d.diag?.long?.length) problems.push(`6 sn'den uzun sahneler (DIAG.long [t0, süre, ad]): ${JSON.stringify(d.diag.long)}`);

  const dur = readDur(editDir);
  if (!reels) return { problems, chapters: d.chapters ?? [] };
  try {
    const reels = JSON.parse(fs.readFileSync(path.join(editDir, "reels.json"), "utf8")) as { a: number; b: number; hook: string }[];
    if (!Array.isArray(reels) || reels.length !== 4) problems.push("reels.json tam 4 öğe olmalı.");
    else
      reels.forEach((r, i) => {
        const L = r.b - r.a;
        if (!(typeof r.a === "number" && typeof r.b === "number" && r.hook)) problems.push(`reels.json[${i}] a/b/hook eksik.`);
        else if (L < 28 || L > 52 || r.a < 0 || r.b > dur + 0.01) problems.push(`reels.json[${i}] aralığı geçersiz (${r.a}–${r.b}, ${L.toFixed(1)} sn; 30–50 sn ve ≤ ${dur.toFixed(1)}).`);
      });
  } catch (err) {
    problems.push(`reels.json okunamadı: ${(err as Error).message}`);
  }
  return { problems, chapters: d.chapters ?? [] };
}

function readDur(editDir: string): number {
  const m = fs.readFileSync(path.join(editDir, "words.js"), "utf8").match(/window\.DUR=([\d.]+)/);
  return m ? Number(m[1]) : 0;
}

export function formatChapters(chapters: { title: string; t: number }[]): string {
  const fmt = (t: number) => {
    const s = Math.max(0, Math.floor(t));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const list = [...chapters].sort((a, b) => a.t - b.t);
  const lines = list.length && list[0].t < 1 ? [] : ["0:00 Intro"];
  for (const c of list) lines.push(`${fmt(c.t)} ${c.title}`);
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------- render

export interface RenderOptions {
  editDir: string;
  jobDir: string;
  outputDir: string;
  env: NodeJS.ProcessEnv;
  log: Log;
  /** false ise dikey reel render edilmez. */
  reels?: boolean;
}

function pipelineArgs(editDir: string): { deliver: string[]; reel: string[] } {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(editDir, "pipeline.json"), "utf8")) as {
      deliverArgs?: string[];
      reelArgs?: string[];
    };
    return { deliver: p.deliverArgs ?? DEFAULT_DELIVER_ARGS, reel: p.reelArgs ?? DEFAULT_REEL_ARGS };
  } catch {
    return { deliver: DEFAULT_DELIVER_ARGS, reel: DEFAULT_REEL_ARGS };
  }
}

function lanes(): number {
  return Math.max(2, Math.min(6, os.cpus().length - 2));
}

/** [a,b) aralığını kare sınırlarında n parçaya böler. */
function splitRange(a: number, b: number, n: number): number[] {
  const f0 = Math.round(a * 30);
  const f1 = Math.round(b * 30);
  const cuts: number[] = [];
  for (let i = 0; i <= n; i++) cuts.push(Math.round(f0 + ((f1 - f0) * i) / n) / 30);
  return cuts;
}

async function renderParts(
  o: RenderOptions,
  page: string,
  prefix: string,
  a: number,
  b: number,
  n: number,
  extraEnv: Record<string, string>
): Promise<string[]> {
  const cuts = splitRange(a, b, n);
  const parts: string[] = [];
  const jobs: Promise<string>[] = [];
  for (let i = 0; i < n; i++) {
    const out = path.join("out", `${prefix}${i}.mp4`);
    parts.push(out);
    const done = path.join(o.editDir, "out", `${prefix}${i}.done`);
    if (fs.existsSync(done) && newer(done, inputsFor(o.editDir))) continue;
    jobs.push(
      run("node", ["tools/render.js", page, out, String(cuts[i]), String(cuts[i + 1])], {
        cwd: o.editDir,
        env: { ...o.env, ...extraEnv },
        outFile: path.join(o.editDir, "logs", `${prefix}${i}.log`),
      }).then((log) => {
        if (/PAGEERR/.test(log)) o.log(`Uyarı (${prefix}${i}): ${log.split("\n").find((l) => l.includes("PAGEERR"))}`);
        fs.writeFileSync(done, "");
        return log;
      })
    );
  }
  await Promise.all(jobs);
  return parts;
}

function inputsFor(editDir: string): string[] {
  return ["scenes.js", "lib2.js", "lib.js", "engine.js", "style.css", "job.js", "photos.js", "index.html", "words.js"].map((f) =>
    path.join(editDir, f)
  );
}

async function concat(o: RenderOptions, parts: string[], listName: string): Promise<string> {
  const list = path.join(o.editDir, "out", listName);
  fs.writeFileSync(list, parts.map((p) => `file '${path.basename(p)}'`).join("\n") + "\n");
  return list;
}

/** Miks + önizleme + tam render + teslim sıkıştırması + reels + thumbnail. */
export async function renderAll(o: RenderOptions): Promise<void> {
  const { editDir, env, log } = o;
  const ff = (args: string[], name: string) => run("ffmpeg", ["-y", "-loglevel", "error", ...args], { cwd: editDir, env, outFile: path.join(editDir, "logs", `${name}.log`) });
  fs.mkdirSync(path.join(editDir, "out"), { recursive: true });
  const dur = readDur(editDir);
  const args = pipelineArgs(editDir);
  const inputs = inputsFor(editDir);

  // 1) Ses miksi
  const mix = path.join(editDir, "mix.m4a");
  if (!newer(mix, [path.join(editDir, "sfx.json"), path.join(editDir, "tools", "audio.py")])) {
    log("Ses miksi hazırlanıyor...");
    const out = await run("python3", ["tools/audio.py"], { cwd: editDir, env, outFile: path.join(editDir, "logs", "audio.log") });
    log(`Miks hazır. ${out.trim().split("\n").pop() ?? ""}`);
  }

  // 2) Önizleme (ilk ~90 sn, 720p) — panel otomatik gösterir
  const preview = path.join(o.jobDir, "preview.mp4");
  if (!newer(preview, inputs)) {
    log("Önizleme render ediliyor (ilk ~90 sn)...");
    const pEnd = Math.min(92, dur);
    const parts = await renderParts(o, "index.html", "pv", 0, pEnd, 3, { SCALE: "0.6667", CRF: "24", PRESET: "veryfast" });
    const list = await concat(o, parts, "pv.txt");
    await ff(["-f", "concat", "-safe", "0", "-i", list, "-ss", "0", "-t", String(pEnd), "-i", "mix.m4a", "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-vf", "scale=1280:720", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", preview], "preview");
    log("Önizleme hazır: preview.mp4");
  }

  // 3) Tam render
  const master = path.join(editDir, "out", "master.mp4");
  if (!newer(master, [...inputs, mix])) {
    const n = lanes();
    log(`Tam render başladı: ${n} kulvar, ${(dur / 60).toFixed(1)} dk.`);
    const t0 = Date.now();
    const parts = await renderParts(o, "index.html", "p", 0, dur, n, { CRF: "18", PRESET: "veryfast" });
    const list = await concat(o, parts, "list.txt");
    await ff(["-f", "concat", "-safe", "0", "-i", list, "-i", "mix.m4a", "-map", "0:v", "-map", "1:a", "-c", "copy", "-shortest", "-movflags", "+faststart", master], "master");
    log(`Tam render bitti (${Math.round((Date.now() - t0) / 60000)} dk).`);
  }

  // 4) Teslim sıkıştırması
  fs.mkdirSync(o.outputDir, { recursive: true });
  const video = path.join(o.outputDir, "video.mp4");
  if (!newer(video, [master])) {
    log("Teslim sıkıştırması...");
    await ff(["-i", master, ...args.deliver, "-c:a", "copy", "-movflags", "+faststart", video], "deliver");
    log(`video.mp4 hazır (${(fs.statSync(video).size / 1e6).toFixed(0)} MB).`);
  }

  // 5) Reels (kanalda kapalıysa atla)
  if (o.reels !== false) {
  const reels = JSON.parse(fs.readFileSync(path.join(editDir, "reels.json"), "utf8")) as { a: number; b: number; hook: string }[];
  fs.writeFileSync(path.join(editDir, "reels.js"), `window.REELS=${JSON.stringify(reels)};\n`);
  const reelDir = path.join(o.outputDir, "Reels");
  fs.mkdirSync(reelDir, { recursive: true });
  fs.mkdirSync(path.join(editDir, "reels"), { recursive: true });
  const reelInputs = [...inputs, path.join(editDir, "reel.html"), path.join(editDir, "reels.json"), mix];
  const pending = reels.map((_, i) => i).filter((i) => !newer(path.join(reelDir, `reel-${i + 1}.mp4`), reelInputs));
  if (pending.length) {
    log(`${pending.length} reel render ediliyor...`);
    await Promise.all(
      pending.map(async (i) => {
        const r = reels[i];
        const L = +(r.b - r.a).toFixed(3);
        const raw = path.join("reels", `raw${i}.mp4`);
        await run("node", ["tools/render.js", "reel.html", raw, "0", String(L)], {
          cwd: editDir,
          env: { ...env, W: "1080", H: "1920", FN: "renderReel", Q: `?r=${i}`, CRF: "18", PRESET: "veryfast" },
          outFile: path.join(editDir, "logs", `reel${i}.log`),
        });
        const fo = Math.max(0, L - 0.4).toFixed(3);
        await ff(["-i", raw, "-ss", String(r.a), "-t", String(L), "-i", "mix.m4a", "-map", "0:v", "-map", "1:a", ...args.reel, "-pix_fmt", "yuv420p", "-af", `afade=t=in:d=0.15,afade=t=out:st=${fo}:d=0.4,loudnorm=I=-14:TP=-1.5:LRA=11`, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", path.join(reelDir, `reel-${i + 1}.mp4`)], `reel${i}-enc`);
      })
    );
    log("Reels hazır.");
  }
  } else log("Reels bu kanalda kapalı; atlandı.");

  // 6) Thumbnail
  const thumbsOut = path.join(o.outputDir, "Thumbnails");
  fs.mkdirSync(thumbsOut, { recursive: true });
  await run("node", ["tools/thumbs.js"], { cwd: editDir, env, outFile: path.join(editDir, "logs", "thumbs.log") });
  for (const f of fs.readdirSync(path.join(editDir, "thumbs"))) {
    if (/\.(png|jpe?g)$/i.test(f)) fs.copyFileSync(path.join(editDir, "thumbs", f), path.join(thumbsOut, f));
  }
  log("Thumbnail'ler kopyalandı.");
}

/** Şablonu olmayan kanalda, başarılı teslimden sonra motoru şablon olarak saklar. */
export function saveTemplateIfMissing(editDir: string, channel: string, log: Log): void {
  if (hasTemplate(channel)) return;
  const tdir = templateDir(channel);
  fs.mkdirSync(tdir, { recursive: true });
  for (const f of TEMPLATE_FILES) {
    const from = path.join(editDir, f);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(tdir, f), { recursive: true });
  }
  const nm = path.join(editDir, "node_modules");
  if (fs.existsSync(nm)) fs.cpSync(nm, path.join(tdir, "node_modules"), { recursive: true, dereference: true });
  log(`Motor "${channel}" kanalı için şablona kaydedildi: ${path.relative(PROJECT_ROOT, tdir)} (sonraki videolar buradan başlar).`);
}
