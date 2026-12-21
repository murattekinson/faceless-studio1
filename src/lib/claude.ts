import { spawn } from "node:child_process";
import path from "node:path";
import { PROJECT_ROOT } from "./env";
import { channelProfilePrompt, economyEnabled, findCustomChannel, reelsEnabled } from "./channels";

export interface ClaudeRunOptions {
  claudeBin: string;
  prompt: string;
  /** Erişime açılacak ek klasörler (iş klasörü, masaüstü teslim klasörü). */
  addDirs: string[];
  /** PATH'e eklenecek klasörler (ffmpeg için). */
  extraPathDirs: string[];
  /**
   * Oturum kimliği (UUID). continueSession yoksa yeni oturum bu kimlikle açılır;
   * varsa bu kimlikli oturuma devam edilir. Paralel işlerde "-c" (cwd'deki son
   * oturum) başka işin oturumunu yakalayabileceği için kimlik zorunlu tutulur.
   */
  sessionId: string;
  /** true ise sessionId'li oturuma devam eder (düzeltme turu). */
  continueSession?: boolean;
  /** Claude modeli (örn. "sonnet"); boşsa hesabın varsayılanı. */
  model?: string;
  log: (line: string) => void;
}

/**
 * Claude Code'u -p + stream-json ile çalıştırır; asistan metnini ve araç
 * kullanımını log'a akıtır. Çıkış kodu 0 değilse hata fırlatır.
 */
/** Geçici ağ/sunucu hatası mı? (Kullanım limiti hariç: onu beklemek anlamsız.) */
function isTransient(text: string): boolean {
  if (/hit your .*limit|usage credits/i.test(text)) return false;
  return /API Error|ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|Can't reach|overloaded|\b5\d\d\b|fetch failed/i.test(text);
}

/**
 * runClaude + geçici hatada otomatik devam: 60 sn bekleyip AYNI oturumu
 * kaldığı yerden sürdürür (en fazla 3 kez), böylece yapılan iş baştan yazılmaz.
 */
export async function runClaudeWithRetry(opts: ClaudeRunOptions): Promise<void> {
  let current = opts;
  for (let attempt = 0; ; attempt++) {
    try {
      await runClaude(current);
      return;
    } catch (err) {
      const msg = (err as Error).message;
      if (attempt >= 3 || !isTransient(msg)) throw err;
      opts.log(`Bağlantı hatası; 60 sn sonra aynı oturum kaldığı yerden sürdürülecek (deneme ${attempt + 1}/3).`);
      await new Promise((r) => setTimeout(r, 60_000));
      current = {
        ...opts,
        continueSession: true,
        prompt: "Bağlantı koptuğu için oturum yarıda kaldı. Kaldığın yerden devam et; tamamladığın işi tekrarlama.",
      };
    }
  }
}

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
  if (opts.model) args.push("--model", opts.model);
  if (opts.continueSession) args.push("--resume", opts.sessionId);
  else args.push("--session-id", opts.sessionId);
  for (const dir of opts.addDirs) args.push("--add-dir", dir);

  const env = { ...process.env };
  if (opts.extraPathDirs.length) {
    env.PATH = `${opts.extraPathDirs.join(":")}:${env.PATH ?? ""}`;
  }

  let lastResult = "";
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
          num_turns?: number;
          usage?: {
            cache_read_input_tokens?: number;
            cache_creation_input_tokens?: number;
            output_tokens?: number;
          };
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
          lastResult = String(event.result ?? "");
          opts.log(`[claude:sonuç] ${event.subtype ?? ""} ${String(event.result ?? "").slice(0, 400)}`);
          const u = event.usage;
          if (u) {
            const k = (n?: number) => `${((n ?? 0) / 1000).toFixed(0)}k`;
            opts.log(
              `[claude:kullanım] ${event.num_turns ?? "?"} tur · cache-read ${k(u.cache_read_input_tokens)} · cache-write ${k(u.cache_creation_input_tokens)} · çıktı ${k(u.output_tokens)}`
            );
          }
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
      else reject(new Error(`Claude ${code} koduyla çıktı.${lastResult ? ` ${lastResult.slice(0, 300)}` : ""}`));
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

/** Kurgu oturumu 1: sahneler, reel seçimi, thumbnail tasarımı ve kare kontrolü. */
export function scenesPrompt(params: {
  channel: string;
  topic: string;
  jobDir: string;
  editDir: string;
  fromTemplate: boolean;
  contractPath: string;
}): string {
  const profile = channelProfilePrompt(params.channel);
  const e = params.editDir;
  const reelsOn = reelsEnabled(params.channel);
  const eco = economyEnabled(params.channel);
  const reelFile = reelsOn ? ", reel.html" : "";
  const engine = params.fromTemplate
    ? `Kanal şablonu kurgu klasörüne kopyalandı: engine.js, lib.js, style.css, index.html${reelFile}, tools/, node_modules. Bunlar önceki videolarda onaylanmış motor; YENİDEN YAZMA ve eski işlerin klasörlerine (data/jobs/*) BAKMA. engine.js ve lib.js'i birer kez oku (API'yi öğrenmek için), sonra tekrar okuma. Bu videoya özel çizimleri lib2.js'e yaz. Motorda gerçek bir hata bulursan küçük bir Edit ile düzelt ve sonuç mesajında belirt.`
    : `Bu kanal için henüz şablon yok. Motoru skill'deki kanal görsel diline göre bu klasörde kur (engine.js, lib.js, style.css, index.html${reelFile}; tools/ hazır). Sözleşmeye uy ki runner render edebilsin; başarılı teslimden sonra motor bu kanalın şablonu olarak saklanacak, bu yüzden videoya özel olanı lib2.js / scenes.js'te tut. Mimari örneği gerekirse ${path.join(PROJECT_ROOT, "templates/machineink")} içindeki engine.js'e bir kez bakabilirsin.`;
  return `Bu bir TAM OTOMATİK kurgu oturumu (Murat'ın Mac'i, localhost otomasyonu). Soru sorma, onay bekleme.

Önce şu iki dosyayı oku:
- ${path.join(e, "SKILL.auto.md")}: faceless-video-uretim skill'inin otomasyonda geçerli bölümleri. Görsel kalite, yoğunluk, palet, chapter, reel ve thumbnail kuralları aynen geçerli.
- ${params.contractPath}: runner ile senin aranda dosya sözleşmesi ve araçlar.
${profile ? `\n${profile}\n` : ""}
Kanal: ${params.channel}
Konu: ${params.topic}
Senaryo + chapter başlıkları + kaynaklar: ${path.join(params.jobDir, "script.md")}
Kurgu klasörü: ${e} (words.js, job.js, photos.js hazır; kelime zamanları alignment.json'dan alındı, yeniden hizalama YAPMA)

${engine}

Senin işin (yalnız bunlar):
1. job.js'te kicker / intro / reelTag'i konuya göre düzenle.
2. scenes.js (+ gerekirse lib2.js): ${eco ? "EKONOMİ MODU görsel yoğunluk: sahne süresi 6–10 sn (tam ekran fotoğraf + yavaş Ken Burns bu süreyi taşır); skill'deki 4–6 sn kuralı bu kanalda GEÇERLİ DEĞİL, DIAG.long'da 10 sn'ye kadar sahneler sorun sayılmaz. Hedef: dakikada ~7–9 sahne" : "skill'deki görsel yoğunluk (en geç 4–6 sn'de yeni sahne veya sert kesme; chapter kartı dışında tek görsel 6 sn'den uzun kalmasın)"}, chapter kartları (CH), efektler (sfx).
3. Belgesel kanallarda (machineink, Scamrupt ve What If dışındaki her kanal) dakikada en az 2 Wikimedia fotoğrafı: tools/search.py → tools/fetch.py → tools/photos.py. Lisansı açık olmayanı kullanma. Uygun fotoğraf yoksa o vuruşu kodla çiz ve devam et. What If'te fotoğraf yok, tümü piksel art.
${reelsOn ? "4. reels.json: skill'deki seçim kurallarıyla tam 4 reel (30–50 sn, kendi içinde mini hikâye, ilk saniyede kanca, chapter kartına taşmayan aralık)." : "4. Bu kanalda REEL YOK: reels.json, reel.html yazma, reel seçimi ve reel kontrolü yapma."}
5. thumbs.html: skill'deki thumbnail kuralları, 3–4 varyant, tam renkli ve tanınır.

Kalite kontrolü (atlama):
- node tools/dump.js → DIAG.missing / DIAG.long / PAGEERR temiz olmalı.
- Her sahneden süresinin ~%75'inde bir kare (tools/still.js) → tools/sheet.py ile 6'lık contact sheet'ler (cs/ altına; her hücrede dosya adı = zaman).
${eco ? `- EKONOMİ MODU kontrolü (aşağıdaki genel kontrol maddelerinin YERİNE geçer): dump.js temiz olsun. Sahnelerden kare al, 6'lık contact sheet'ler yap; sheet'leri EN FAZLA 2 alt ajana böl (biri thumbnail'leri de kontrol etsin), TEK TUR. Bulguları düzelt, düzeltmeden sonra yeniden alt ajan kontrolü YAPMA (yalnız dump.js). Wikimedia arama hatası verirse en fazla 2 deneme yap, sonra o vuruşu çiz ve devam et.\n- (Aşağıdaki ayrıntılı kontrol maddeleri ekonomi modunda yalnız alt ajan görev metni için referanstır.)\n` : ""}- Contact sheet'lere KENDİN BAKMA: görseller ana bağlamda birikip her turda yeniden okunuyor. Sheet'leri 4'erli gruplara böl ve her grup için Agent aracıyla bir alt ajan başlat (hepsini aynı mesajda paralel; model belirtme, aynı model kullanılsın). Alt ajana verilecek görev: "Şu contact sheet'lere Read ile bak: <yollar>. 1920×1080 belgesel videosunun kareleri; altyazı kutusu altta. Her sorunlu kare için tek satır yaz: <dosya/zaman> — <sorun> — <önerilen düzeltme>. Aranacaklar: metin taşması/kırpılması, üst üste binen öğeler, altyazının örttüğü özne, boş veya zayıf sahne, bulanık/yanlış ölçekli görsel, okunmayan küçük yazı, palet dışı renk. Sorun yoksa 'TEMİZ' yaz. Dosya değiştirme." Bulgulara göre scenes.js/lib2.js'i düzelt.
- Düzeltmeden sonra yalnız değişen sahnelerin karelerini yeni bir sheet'e koy ve aynı şekilde bir alt ajana kontrol ettir.
- ${reelsOn ? "Reel (1–2 kare; reels.js'i reels.json'dan kendin üret) ve thumbnail" : "Thumbnail"} (node tools/thumbs.js) görsellerini de aynı yöntemle tek bir alt ajana kontrol ettir; thumbnail için ek ölçüt: konu anında tanınıyor mu, metin mobilde okunur mu, renkler tam ve canlı mı.

Verimlilik kuralları (kaliteyi etkilemez, gereksiz token harcamasını keser):
- Render, ses miksi, önizleme MP4'ü, reel MP4'leri, teslim sıkıştırması ve teslim klasörüne kopyalama RUNNER'IN işi: bunları başlatma, arka plan süreci açma, bekleme veya izleme yapma (Monitor/ScheduleWakeup/sleep yok).
- Uzun komut çıktısını dosyaya yönlendir, yalnız son satırları/özeti yazdır (örn. \`> logs/x.log 2>&1; tail -5 logs/x.log\`). npm ls, büyük JSON, words.js, sfx.json gibi dosyaları cat etme.
- Yazdığın dosyayı tekrar baştan okuma; değişiklikleri Edit ile yap, scenes.js'i baştan yeniden yazma.
- Görsellere ana oturumda Read ile bakma (yukarıdaki alt ajan yöntemi); görselleri gerekenden büyük üretme.

Bitirdiğinde runner dosyaları doğrulayıp render'a geçecek; sorun bulursa aynı oturumda sana liste ile döner. Sonunda tek paragraf özet yaz (sahne sayısı, chapter'lar, fotoğraf sayısı, dikkat edilecek nokta).`;
}

export function scenesFixPrompt(problems: string[]): string {
  return `Runner kontrolü şu sorunları buldu:
${problems.map((p) => `- ${p}`).join("\n")}

Bunları düzelt (Edit ile), node tools/dump.js ile doğrula, değişen sahnelerin karelerine bak. Render başlatma, soru sorma.`;
}

/** Kurgu oturumu 2: yayın metinleri. Küçük, temiz bağlamla ayrı oturum. */
export function notesPrompt(params: {
  channel: string;
  topic: string;
  jobDir: string;
  editDir: string;
  outputDir: string;
  skillNotes: string;
  chapters: string;
}): string {
  const profile = channelProfilePrompt(params.channel);
  const credits = path.join(params.editDir, "photos_raw", "meta.json");
  const lang = findCustomChannel(params.channel)?.language || "İngilizce";
  const reelsOn = reelsEnabled(params.channel);
  return `Bu TAM OTOMATİK bir akış; soru sorma. Video${reelsOn ? ", reels" : ""} ve thumbnail'ler üretildi. Görevin yalnızca yayın metinlerini yazmak.

Skill'in ilgili kuralları:
<skill>
${params.skillNotes}
</skill>
${profile ? `\n${profile}\n` : ""}
Kanal: ${params.channel}
Konu: ${params.topic}

Girdiler:
- Senaryo + kaynaklar: ${path.join(params.jobDir, "script.md")}
${reelsOn ? `- Reels (aralık + kanca): ${path.join(params.editDir, "reels.json")}\n` : ""}- Thumbnail'ler: ${path.join(params.outputDir, "Thumbnails")} (başlıklarla eşlemek için her birine bir kez bak)
- Fotoğraf atıfları (varsa): ${credits}
- Gerçek ses zamanlarıyla chapter listesi (olduğu gibi kullan):
${params.chapters}
Çıktı: ${path.join(params.outputDir, "yayin-notlari.md")} — yayın metinleri DOSYAYA yazılır:
- Tüm yayın metinleri (başlıklar, açıklamalar, etiketler, hashtag'ler) ${lang} yazılır.
- Uzun video: 5 başlık önerisi (her biri hangi thumbnail dosyasıyla) ve tercihin, YouTube açıklaması (kanca paragrafı, yukarıdaki chapter listesi, yorum sorusu, kaynak satırı, varsa fotoğraf atıfları, 6–8 hashtag), etiket listesi.
${reelsOn ? "" : "(Bu kanalda reel yok; reel bölümü yazma.)\n"}${reelsOn ? `- Her reel için (reel-1..reel-4): başlık, ${lang} açıklama (kanca + bağlam + yorum sorusu + "tam video → bio'daki link" anlamında ${lang} bir satır + 5–6 hashtag) ve önerilen paylaşım sırası.` : ""}
Dosyayı yazınca bitir.`;
}
