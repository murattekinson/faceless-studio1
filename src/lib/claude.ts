import { spawn } from "node:child_process";
import path from "node:path";
import { PROJECT_ROOT } from "./env";
import { channelProfilePrompt } from "./channels";

export interface ClaudeRunOptions {
  claudeBin: string;
  prompt: string;
  /** Erişime açılacak ek klasörler (iş klasörü, masaüstü teslim klasörü). */
  addDirs: string[];
  /** PATH'e eklenecek klasörler (ffmpeg için). */
  extraPathDirs: string[];
  /** true ise aynı cwd'deki son oturuma devam eder (düzeltme turu). */
  continueSession?: boolean;
  log: (line: string) => void;
}

/**
 * Claude Code'u -p + stream-json ile çalıştırır; asistan metnini ve araç
 * kullanımını log'a akıtır. Çıkış kodu 0 değilse hata fırlatır.
 */
export function runClaude(opts: ClaudeRunOptions): Promise<void> {
  const args = [
    "-p",
    opts.prompt,
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "bypassPermissions",
  ];
  if (opts.continueSession) args.push("-c");
  for (const dir of opts.addDirs) args.push("--add-dir", dir);

  const env = { ...process.env };
  if (opts.extraPathDirs.length) {
    env.PATH = `${opts.extraPathDirs.join(":")}:${env.PATH ?? ""}`;
  }

  return new Promise((resolve, reject) => {
    const child = spawn(opts.claudeBin, args, {
      cwd: PROJECT_ROOT,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let buffer = "";
    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const event = JSON.parse(trimmed) as {
          type?: string;
          subtype?: string;
          result?: string;
          message?: {
            content?: Array<{
              type?: string;
              text?: string;
              name?: string;
              input?: Record<string, unknown>;
            }>;
          };
        };
        if (event.type === "assistant" && event.message?.content) {
          for (const block of event.message.content) {
            if (block.type === "text" && block.text?.trim()) {
              opts.log(`[claude] ${block.text.trim()}`);
            } else if (block.type === "tool_use" && block.name) {
              const hint =
                typeof block.input?.command === "string"
                  ? ` ${String(block.input.command).slice(0, 120)}`
                  : typeof block.input?.file_path === "string"
                    ? ` ${block.input.file_path}`
                    : "";
              opts.log(`[claude:araç] ${block.name}${hint}`);
            }
          }
        } else if (event.type === "result") {
          opts.log(`[claude:sonuç] ${event.subtype ?? ""} ${String(event.result ?? "").slice(0, 400)}`);
        }
      } catch {
        opts.log(`[claude:ham] ${trimmed.slice(0, 300)}`);
      }
    };

    child.stdout.on("data", (data: Buffer) => {
      buffer += data.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handleLine(line);
    });
    child.stderr.on("data", (data: Buffer) => {
      const text = data.toString("utf8").trim();
      if (text) opts.log(`[claude:stderr] ${text.slice(0, 500)}`);
    });

    child.on("error", (err) => reject(new Error(`Claude başlatılamadı: ${err.message}`)));
    child.on("close", (code) => {
      if (buffer.trim()) handleLine(buffer);
      if (code === 0) resolve();
      else reject(new Error(`Claude ${code} koduyla çıktı.`));
    });
  });
}

export function scriptPrompt(params: {
  channel: string;
  topic: string;
  durationMinutes: number;
  jobDir: string;
}): string {
  const words = Math.round(params.durationMinutes * 150);
  const lo = Math.round(words * 0.85);
  const hi = Math.round(words * 1.15);
  const profile = channelProfilePrompt(params.channel);
  return `Önce ${path.join(PROJECT_ROOT, ".claude/skills/longform-script/SKILL.md")} dosyasını oku ve oradaki tüm kurallara uy.
${profile ? `\n${profile}\n` : ""}
Görev: "${params.channel}" kanalı için "${params.topic}" konulu long-form seslendirme scripti yaz.
Hedef süre ${params.durationMinutes} dakika (yaklaşık ${lo}–${hi} kelime).

Skill'in gerektirdiği web araştırmasını yap (en az 5-8 bağımsız kaynak, iddia-kaynak tablosu), sonra İKİ dosya yaz:

1. ${path.join(params.jobDir, "script.md")}
   Skill'in çıktı formatı: chapter başlıkları kalın ve ayrı satırda olan seslendirme metni,
   ardından "---" ve numaralı Kaynaklar listesi ([Başlık](URL)), kelime sayısı + tahmini süre
   satırı, Notlar, isteğe bağlı thumbnail fikri.

2. ${path.join(params.jobDir, "voiceover.txt")}
   SADECE seslendirilecek metin: chapter başlıkları YOK, markdown YOK, kaynaklar YOK,
   köşeli parantez / sahne notu / emoji YOK. Paragraflar boş satırla ayrılır
   (ElevenLabs break etiketi kullanma). Bu dosya olduğu gibi ElevenLabs'e gönderilecek.

Bu tam otomatik bir akış: soru sorma, onay bekleme, iki dosyayı yazıp bitir.`;
}

export function scriptFixPrompt(problems: string[]): string {
  return `Yazdığın script şu kontrollerden geçemedi:
${problems.map((p) => `- ${p}`).join("\n")}

script.md ve voiceover.txt dosyalarını aynı yerlerine, sorunları giderecek şekilde yeniden yaz. Soru sorma.`;
}

export function editPrompt(params: {
  channel: string;
  topic: string;
  jobDir: string;
  outputDir: string;
  ffmpegDir: string;
}): string {
  const profile = channelProfilePrompt(params.channel);
  return `Önce ${path.join(PROJECT_ROOT, ".claude/skills/faceless-video-uretim/SKILL.md")} dosyasını oku ve oradaki kurallara uy. Bu, Claude Code ortamında (Murat'ın Mac'inde, localhost otomasyonu içinde) çalışan TAM OTOMATİK bir üretimdir; skill'deki bulut-konteyner/device_bash/SendUserFile mekanizmaları yerine doğrudan Bash ve dosya araçlarını kullan.
${profile ? `\n${profile}\n` : ""}
Kanal: ${params.channel}
Konu: ${params.topic}

Girdiler (hepsi hazır, yeniden üretme):
- Senaryo + chapter başlıkları + kaynaklar: ${path.join(params.jobDir, "script.md")}
- Seslendirme: ${path.join(params.jobDir, "voice.mp3")}
- Altyazı: ${path.join(params.jobDir, "voice.srt")}
- Kelime hizası: ${path.join(params.jobDir, "alignment.json")} (ElevenLabs karakter zamanlarından; pocketsphinx hizalaması YAPMA, bu dosyayı kullan)

Ortam:
- ffmpeg: ${params.ffmpegDir} içinde (PATH'e eklendi).
- Chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome". Sahne render'ında headless kullanabilirsin (puppeteer-core'u npm ile kurabilirsin).
- Ara dosyalar: ${path.join(params.jobDir, "edit")} klasörüne.

Tam otomatik kurallar (skill'in onay akışının yerine geçer):
- Erken önizleme (bilgilendirme, onay kapısı DEĞİL): kurguya başlarken ÖNCE videonun ilk ~90 saniyesini (intro + ilk chapter kartı) 720p düşük boyutlu (crf 26 civarı) bir MP4 olarak ${path.join(params.jobDir, "preview.mp4")} yoluna render edip kaydet; panel bu dosyayı otomatik gösterir. Dosyayı yazdıktan SONRA onay/geri bildirim BEKLEMEDEN tam üretime devam et.
- Onay/önizleme için DURMA: önizlemeyi gönderip bekleme yok, fotoğraf indirme onayı yok. Kendi contact-sheet kare kontrolünü yap, sorunları kendin düzelt, devam et.
- Görsel yoğunluk (skill'deki "görsel gerekiyorsa" gevşekliğini ezer; "~50 sahne" hız ölçümüdür, tavan veya hedef değildir): uzun videoda en geç 4–6 saniyede bir yeni sahne veya sert kesme; chapter kartı dışında tek bir görsel 6 saniyeden uzun kalmasın.
- Belgesel kanallar (machineink, Scamrupt ve What If dışındaki her kanal): dakikada en az 2 Wikimedia fotoğrafı. Yalnızca lisansı açık (kamu malı/CC) görseller; lisansı dosyada kontrol et. Bir vuruş için uygun fotoğraf bulamazsan, erişemezsen veya emin değilsen o vuruşu kodla çizilmiş sahneyle geç ve ilerle; onay isteme, üretimi durdurma.
- What If kanalı: aynı 4–6 sn kesme temposu, tüm görseller piksel art. Fotoğraf arama, indirme ve dakikalık minimum yok.
- Thumbnail: 3-4 varyant, tam renkli ve tanınır; soluk line-art thumbnail YAPMA. Fotoğraf yoksa güçlü tipografik + kodla çizilmiş varyant yap.

Üretilecekler (teslim klasörü: ${params.outputDir} — klasörü oluştur):
1. Uzun video: 1080p 30fps 16:9 MP4, kanala uygun görsel dil, kelime kelime altyazı, chapter kartları, ses miksi (müzik/efekt anlatımı bastırmasın), teslim sıkıştırması. Dosya adı: video.mp4
2. Reels/ altına TAM 4 dikey reel (9:16 1080x1920, 30-50 sn, skill'deki düzen), adları reel-1.mp4 ... reel-4.mp4
3. Thumbnails/ altına thumbnail varyantları (1280x720 PNG/JPG).
4. ${path.join(params.outputDir, "yayin-notlari.md")} — yayın metinleri DOSYAYA yazılır (sohbete değil):
   - Uzun video: 5 başlık önerisi (her biri hangi thumbnail ile), YouTube açıklaması (kanca paragrafı, 0:00'dan başlayan chapter listesi gerçek ses zamanlarıyla, yorum sorusu, kaynak satırı, varsa fotoğraf atıfları, 6-8 hashtag), etiket listesi.
   - Her reel için: başlık, İngilizce açıklama (kanca + bağlam + yorum sorusu + "Full story → link in bio" + 5-6 hashtag) ve önerilen paylaşım sırası.

Uzun render'ları parçalara bölerek arka planda nohup ile çalıştırabilirsin ama bitmelerini bekleyip birleştirmeden işi bitirme. İş bitmeden durma, soru sorma. Bittiğinde teslim klasöründe video.mp4, Reels/reel-1..4.mp4, Thumbnails/ ve yayin-notlari.md eksiksiz olmalı.`;
}
