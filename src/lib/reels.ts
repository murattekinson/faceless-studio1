import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PROJECT_ROOT } from "./env";
import type { WordTiming } from "./elevenlabs";

/**
 * Reels modu: 40–50 sn dikey (1080×1920) stok-video reels.
 * Script (Claude, reel.json) → ses (ai33, mevcut synthesize) → stok klipler (Pexels,
 * yedek Pixabay) → ortada kelime kelime vurgulu altyazı + üst başlık + CTA kartı.
 */

export const REEL_W = 1080;
export const REEL_H = 1920;
export const REEL_FPS = 30;
export const DEFAULT_CTA = "Tarifi kaybetmemek için kaydet, yarın sabah başla.";

export interface ReelShot {
  /** Seslendirmede okunacak metin (tam cümle ya da cümle parçası). */
  say: string;
  /** Stok video araması, İngilizce 2–4 kelime. */
  query: string;
  /** Klipte mutlaka görünmesi gereken ana öğe, İngilizce 1–2 kelime (örn. "date fruit", "walnut"). */
  subject: string;
  /**
   * "ingredient": malzeme/hazırlanış (subject etiketlerde birebir aranır).
   * "body": 3D anatomi, organ, hücre animasyonu. "lifestyle": mutlu/sağlıklı insanlar, spor, uyku.
   * body/lifestyle sahnelerde eşleşme gevşektir.
   */
  kind?: "ingredient" | "body" | "lifestyle";
}

export interface ReelPlan {
  /** Üst başlık / kapak yazısı, örn. "MAYDANOZ + BAL". */
  title: string;
  shots: ReelShot[];
  /** CTA bölümünün arka plan klibi için arama. */
  ctaQuery: string;
  /** CTA klibinde görünmesi gereken ana öğe. */
  ctaSubject?: string;
  /** Instagram açıklaması + hashtag'ler. */
  caption: string;
}

export const REEL_WORDS_MIN = 80;
export const REEL_WORDS_MAX = 130;

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function planVoiceover(plan: ReelPlan): string {
  return plan.shots.map((s) => s.say.trim()).join(" ");
}

// ---------------------------------------------------------------- script

export function reelScriptPrompt(p: {
  channelName: string;
  niche: string;
  narrationStyle: string;
  topic: string;
  jobDir: string;
  cta: string;
}): string {
  const out = path.join(p.jobDir, "reel.json");
  return `Instagram Reels için ${p.channelName} hesabına Türkçe bir seslendirme scripti yazacaksın.

Hesap nişi: ${p.niche || "doğal tarifler, ev usulü şifalı karışımlar"}
Anlatım tarzı: ${p.narrationStyle || "sakin, sıcak, güven veren; 30–60 yaş kitlesine hitap eden sade Türkçe"}
Konu: ${p.topic}

Video formatı: arkada stok videolar dönüyor, yapay zeka seslendiriyor, ekranın ortasında kelime kelime altyazı var. Video 40–50 saniye.
Videonun sonunda şu CTA cümlesi otomatik okunacak, sen YAZMA: "${p.cta}"

Akış (bu sırayla):
1. Hook (ilk cümle): merak uyandıran tek cümle. Örn: "Pancarı havuçla sıkıp her sabah bir bardak içerseniz bakın vücudunuzda neler oluyor."
2. Malzemeler: ölçüleriyle (bir orta boy pancar, iki havuç gibi).
3. Hazırlanışı: kısa ve net adımlar.
4. Nasıl tüketilir: ne zaman, ne kadar, kaç gün.
5. Faydaları: 2–3 madde, net ve kendinden emin cümlelerle. Örn: "Sindiriminizi rahatlatır.", "Sabahları size enerji verir.", "Bağışıklığınızı destekler."

Kurallar:
- Toplam ${REEL_WORDS_MIN + 10}–${REEL_WORDS_MAX - 10} kelime (CTA hariç). Kısa cümleler.
- Dil: kendinden emin ve doğal konuş. Fiilleri geniş zamanla kur: "yapar", "verir", "rahatlatır", "destekler", "canlandırır". "-abilir/-ebilir" (yapabilir, iyi gelebilir, destekleyebilir) KULLANMA. "Geleneksel olarak", "araştırmalara göre", "uzmanlara göre", "bilinmektedir" gibi kalıplar KULLANMA. Yapay zeka metni gibi değil, mutfakta tarif anlatan biri gibi konuş.
- Videoda doktor/hastalık/ilaç uyarısı YOK (o açıklamada yer alıyor). "Doktorunuza danışın", "hastaysanız", "ilaç kullanıyorsanız" gibi cümleler yazma.
- Faydalar genel iyi hissetme alanında kalsın (sindirim, enerji, cilt, uyku, bağışıklık, ferahlık). Belirli bir hastalığı tedavi ettiğini söyleme: "kanseri önler", "şekeri düşürür", "tansiyonu bitirir", "taşı düşürür", "yağ eritir" gibi hastalık ve kilo vaatleri yok.
- Konuda geçmeyen malzemeyi (özellikle bal) tarife ekleme; sadece konudaki malzemeleri kullan.
- Sağlığa zararlı miktar ya da uygulama önerme (aşırı doz, aç karnına yüksek miktar çiğ sarımsak gibi).
- Sayıları yazıyla yaz ("üç yemek kaşığı", "on dört gün"); seslendirme doğru okusun.
- Emoji, markdown, parantez, tırnak, kısaltma kullanma. Sadece düz Türkçe cümleler.

Çekim listesi (shots):
- Metni sırayla 7–10 parçaya böl; her parça bir cümle ya da cümlenin doğal bir bölümü (ortalama 10–15 kelime). Parçalar birleşince scriptin TAMAMI eksiksiz ve aynı sırada olmalı.
- Her parça için iki alan yaz:
  - "subject": O sahnede ekranda MUTLAKA görünecek ana malzeme ya da nesne, İngilizce 1–2 kelime. Bu kelimeler stok videonun etiketlerinde birebir aranır; etiketinde geçmeyen klip kullanılmaz. Malzemenin stok sitelerinde kullanılan, tek anlamlı adını yaz: hurma = "date fruit" ("dates" tek başına takvim/randevu demek, YAZMA), ceviz = "walnut", tahin = "tahini", pekmez = "molasses", kuşburnu = "rose hip", ıhlamur = "linden", keten tohumu = "flaxseed", zerdeçal = "turmeric", zencefil = "ginger", tarçın = "cinnamon", maydanoz = "parsley", nohut = "chickpea", pancar = "beetroot", kefir/yoğurt = "yogurt", çay = "tea", bal = "honey".
  - "query": O öğeyi içeren İngilizce 2–4 kelimelik somut sahne araması; subject kelimeleri query'de de geçsin. Örn: subject "walnut" → query "walnut kernels bowl"; subject "date fruit" → query "date fruit plate".
- Her sahneye bir "kind" ver:
  - "ingredient": hook, malzemeler ve hazırlanış cümleleri. Malzeme/hazırlanış/hazır karışım görünür. Stokta zor bulunan malzemelerde (tahin, keten tohumu, pekmez, ıhlamur gibi) yakın ve yaygın bir görüntü seç: tahin → "sesame", keten tohumu → "seeds", pekmez → "syrup", ıhlamur → "herbal tea".
  - "body": fayda cümleleri. 3D/vektörel insan vücudu animasyonu: sindirim → subject "stomach", query "3d stomach anatomy"; bağışıklık → "immune" / "immune cells 3d"; dolaşım/damar → "blood" / "blood vessels 3d"; kalp → "heart" / "human heart 3d"; beyin/odak → "brain" / "human brain 3d"; genel → "anatomy" / "human body anatomy 3d".
  - "lifestyle": enerji, uyku, ferahlık, cilt gibi faydalar ve CTA öncesi. Mutlu ve sağlıklı insanlar: enerji → subject "woman", query "happy woman jogging"; uyku → "sleeping" / "woman sleeping peacefully"; cilt → "skin" / "woman glowing skin"; spor → "yoga" / "woman yoga morning".
  - Dağılım: yaklaşık yarısı "ingredient", kalanı "body" ve "lifestyle" karışık. Fayda cümlelerinin çoğu "body" olsun.
- Ardışık sahnelerde aynı query'yi tekrarlama; aynı subject farklı query ile tekrar edebilir.

Sonucu şu dosyaya YAZ (UTF-8, geçerli JSON, başka hiçbir şey yazma): ${out}
{
  "title": "Kapakta ve videonun üstünde duracak 2–4 kelimelik BÜYÜK HARF başlık, örn. PANCAR + HAVUÇ",
  "shots": [ { "say": "...", "kind": "ingredient | body | lifestyle", "subject": "...", "query": "..." } ],
  "ctaQuery": "CTA bölümü için ana malzemeyi gösteren sakin bir sorgu, örn. walnut kernels wooden table",
  "ctaSubject": "CTA klibinde görünecek ana malzeme, örn. walnut",
  "caption": "Instagram açıklaması: 2–3 cümle özet, malzemeler ve tüketim şekli kısa liste halinde, videonun sonundaki CTA ile aynı çağrı (${p.cta}), en sonda 'Kronik bir rahatsızlığınız varsa tüketmeden önce doktorunuza danışın.' cümlesi ve 6–10 Türkçe hashtag."
}

Dosyayı yazdıktan sonra işin bitti; başka dosya oluşturma.`;
}

export function reelFixPrompt(problems: string[], jobDir: string): string {
  return `${path.join(jobDir, "reel.json")} kontrolden geçmedi. Şu sorunları düzeltip dosyayı yeniden yaz (diğer kuralların hepsi geçerli):
- ${problems.join("\n- ")}`;
}

/** reel.json'u okur ve doğrular. */
export function readReelPlan(jobDir: string): { plan: ReelPlan | null; problems: string[] } {
  const file = path.join(jobDir, "reel.json");
  if (!fs.existsSync(file)) return { plan: null, problems: [`reel.json yazılmamış (${file}).`] };
  let plan: ReelPlan;
  try {
    plan = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    return { plan: null, problems: [`reel.json geçerli JSON değil: ${(err as Error).message}`] };
  }
  const problems: string[] = [];
  if (!plan || typeof plan !== "object") return { plan: null, problems: ["reel.json bir nesne olmalı."] };
  if (typeof plan.title !== "string" || !plan.title.trim()) problems.push("title boş.");
  else if (plan.title.length > 32) problems.push(`title çok uzun (${plan.title.length} karakter; en fazla 32).`);
  if (!Array.isArray(plan.shots) || plan.shots.length < 5 || plan.shots.length > 12) {
    problems.push("shots 5–12 öğeli bir dizi olmalı (hedef 7–10).");
  } else {
    plan.shots.forEach((s, i) => {
      if (!s || typeof s.say !== "string" || !s.say.trim()) problems.push(`shots[${i}].say boş.`);
      else if (/[*#\[\]<>{}"“”()]/.test(s.say)) problems.push(`shots[${i}].say içinde markdown/tırnak/parantez var.`);
      if (!s || typeof s.query !== "string" || !s.query.trim()) problems.push(`shots[${i}].query boş.`);
      else if (countWords(s.query) > 6) problems.push(`shots[${i}].query çok uzun (en fazla 5 kelime).`);
      if (!s || typeof s.subject !== "string" || !s.subject.trim()) problems.push(`shots[${i}].subject boş.`);
      else if (countWords(s.subject) > 2) problems.push(`shots[${i}].subject en fazla 2 kelime olmalı.`);
      else if (/^dates?$/i.test(s.subject.trim())) problems.push(`shots[${i}].subject "${s.subject}" belirsiz; hurma için "date fruit" yaz.`);
      if (s && s.kind && !["ingredient", "body", "lifestyle"].includes(s.kind)) problems.push(`shots[${i}].kind geçersiz.`);
    });
    const vo = planVoiceover(plan).toLocaleLowerCase("tr-TR");
    const hedges = vo.match(/\p{L}+(?:abil|ebil)(?:ir|ecek|iyor|en|irsiniz|irsin)\p{L}*/gu) ?? [];
    if (hedges.length) problems.push(`"-abilir/-ebilir" kullanılmış (${[...new Set(hedges)].join(", ")}); geniş zamanla yaz (yapar, verir, rahatlatır).`);
    for (const banned of ["geleneksel olarak", "araştırmalara göre", "uzmanlara göre", "bilinmektedir", "doktor", "ilaç kullan", "hastaysanız", "hastalığınız"]) {
      if (vo.includes(banned)) problems.push(`Seslendirmede "${banned}" geçiyor; bu ifadeyi kaldır.`);
    }
    const words = countWords(planVoiceover(plan));
    if (words < REEL_WORDS_MIN || words > REEL_WORDS_MAX) {
      problems.push(`Script ${words} kelime; ${REEL_WORDS_MIN + 10}–${REEL_WORDS_MAX - 10} kelime olmalı (CTA hariç).`);
    }
  }
  if (typeof plan.ctaQuery !== "string" || !plan.ctaQuery.trim()) problems.push("ctaQuery boş.");
  if (typeof plan.caption !== "string" || plan.caption.trim().length < 40) problems.push("caption boş ya da çok kısa.");
  return { plan: problems.length ? null : plan, problems };
}

// ---------------------------------------------------------------- stok video

export interface StockClip {
  source: "pexels" | "pixabay" | "pixabay-img" | "own";
  id: string;
  file: string;
  /** Klip süresi (sn). */
  duration: number;
  width: number;
  height: number;
  url: string;
}

interface Candidate {
  /** "pixabay-img": Pixabay fotoğrafı (videoda yavaş zoom ile kullanılır). */
  source: "pexels" | "pixabay" | "pixabay-img" | "own";
  id: string;
  duration: number;
  width: number;
  height: number;
  link: string;
  /** Klibin kendi etiketleri (Pixabay tags / Pexels sayfa adı). Eşleştirme buna göre yapılır. */
  tags: string;
}

const CACHE_DIR = path.join(PROJECT_ROOT, "data", "stock-cache");
const USED_FILE = path.join(CACHE_DIR, "used.txt");
/** v2: arama önbelleği etiketleri de tutar (eski önbellek etiketsizdi, kullanılmaz). */
const SEARCH_DIR = path.join(CACHE_DIR, "search-v2");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "q";
}

function usedLog(): string[] {
  try {
    return fs.readFileSync(USED_FILE, "utf8").trim().split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

/** Son `gap` kullanımda geçen klipler (art arda reellerde aynı klip görünmesin). */
function recentlyUsed(gap: number): Set<string> {
  return gap > 0 ? new Set(usedLog().slice(-gap)) : new Set();
}

function markUsed(key: string): void {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.appendFileSync(USED_FILE, `${key}\n`);
}

/** Basit kök: çoğul/eki at (dates→date, walnuts→walnut, berries→berry). */
function stem(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("es") && /(ch|sh|ss|x|o)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1).map(stem);
}

/**
 * Klip, sahnenin ana öğesini (subject) gerçekten gösteriyor mu? Subject'in TÜM
 * kelimeleri klibin etiketlerinde geçmeli ("date fruit" için hem date hem fruit,
 * "rose hip" için rose ve hip). Etiket yoksa klip kabul edilmez.
 */
/** Etiketinde bunlar varsa klip yemek sahnesi değildir (ginger → kedi, walnut → sincap, honey → arı). */
const OFF_TOPIC = new Set(
  [
    "cat", "kitten", "feline", "kitty", "dog", "puppy", "pet", "squirrel", "chipmunk", "rodent", "mouse", "bird",
    "bee", "honeybee", "bumblebee", "insect", "bug", "dragonfly", "butterfly", "wasp", "beekeeper", "beekeeping",
    "apiary", "beehive", "hive", "animal", "mammal", "wildlife", "christmas", "slideshow", "kaleidoscope",
    "animation", "photo collage", "cartoon", "3d", "render", "market", "bazaar", "souk", "souq", "rain", "forest",
  ].map(stem)
);

function offTopic(c: Candidate, subject: string): boolean {
  const subj = new Set(words(subject));
  return (c.tags || "")
    .toLowerCase()
    .split(",")
    .map((t) => t.trim())
    .some((t) => {
      const ws = words(t);
      return (OFF_TOPIC.has(t) || ws.some((w) => OFF_TOPIC.has(w))) && !ws.some((w) => subj.has(w));
    });
}

const REJECTED_FILE = path.join(CACHE_DIR, "rejected.txt");

/** Görsel kontrolde bu ana öğe için reddedilmiş klipler. */
function rejectedFor(subject: string): Set<string> {
  const key = words(subject).join(" ");
  try {
    return new Set(
      fs.readFileSync(REJECTED_FILE, "utf8").split("\n").filter((l) => l.endsWith(`|${key}`)).map((l) => l.split("|")[0])
    );
  } catch {
    return new Set();
  }
}

export function rejectClip(clipKey: string, subject: string): void {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.appendFileSync(REJECTED_FILE, `${clipKey}|${words(subject).join(" ")}\n`);
}

/** body/lifestyle sahneleri: subject kelimelerinden biri etiketlerin herhangi bir yerinde geçsin, konu dışı olmasın. */
function matchesLoose(c: Candidate, subject: string): boolean {
  // Vücut sahnelerinde 3D/animasyon/render etiketi istenen şey; konu dışı sayılmaz.
  if (offTopic(c, `${subject} 3d render animation`)) return false;
  if (rejectedFor(subject).has(`${c.source}:${c.id}`)) return false;
  const need = words(subject);
  if (!need.length) return true;
  const have = new Set(words(c.tags || ""));
  return need.some((w) => have.has(w));
}

function matchesSubject(c: Candidate, subject: string): boolean {
  const need = words(subject);
  if (!need.length) return true;
  if (offTopic(c, subject)) return false;
  if (rejectedFor(subject).has(`${c.source}:${c.id}`)) return false;
  // Ana öğe klibin ilk 4 etiketinde olmalı (sonlarda geçen etiket genelde arka plandaki ayrıntı).
  const primary = (c.tags || "").split(",").slice(0, 4).join(",");
  const have = new Set(words(primary));
  if (need.every((w) => have.has(w))) return true;
  // "rose hip" ↔ "rosehip" gibi bitişik yazımlar.
  const joined = primary.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return need.length > 1 && joined.includes(need.join(""));
}

async function getJson(url: string, headers: Record<string, string>, log: (l: string) => void): Promise<unknown> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { headers });
    if (res.status === 429) {
      const reset = Number(res.headers.get("x-ratelimit-reset"));
      const waitSec = Number.isFinite(reset) && reset > 0 ? Math.min(120, Math.max(5, reset - Date.now() / 1000)) : 30;
      log(`Stok API limiti doldu (429); ${Math.round(waitSec)} sn bekleniyor...`);
      const err = Object.assign(new Error("rate-limit"), { status: 429 });
      if (attempt === 4) throw err;
      await sleep(waitSec * 1000);
      continue;
    }
    if (!res.ok) {
      if (res.status >= 500 && attempt < 4) {
        await sleep(attempt * 3000);
        continue;
      }
      throw Object.assign(new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`), { status: res.status });
    }
    return res.json();
  }
  throw new Error("Stok API isteği başarısız.");
}

/** Arama sonuçları diskte önbelleğe alınır (aynı sorgu tekrar API'ye gitmez). */
async function cachedSearch(key: string, run: () => Promise<Candidate[]>): Promise<Candidate[]> {
  const file = path.join(SEARCH_DIR, `${key}.json`);
  try {
    const st = fs.statSync(file);
    if (Date.now() - st.mtimeMs < 14 * 24 * 3600 * 1000) return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    // önbellekte yok
  }
  const result = await run();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(result));
  return result;
}

async function searchPexels(query: string, apiKey: string, log: (l: string) => void): Promise<Candidate[]> {
  return cachedSearch(`pexels-${slug(query)}`, async () => {
    const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=30`;
    const data = (await getJson(url, { Authorization: apiKey }, log)) as {
      videos?: {
        id: number;
        duration: number;
        url?: string;
        video_files?: { width: number; height: number; link: string; file_type: string }[];
      }[];
    };
    const out: Candidate[] = [];
    for (const v of data.videos ?? []) {
      const files = (v.video_files ?? []).filter(
        (f) => f.file_type === "video/mp4" && f.width && f.height && f.height > f.width && f.height >= 1280
      );
      if (!files.length) continue;
      files.sort((a, b) => Math.abs(a.height - 1920) - Math.abs(b.height - 1920));
      const f = files[0];
      // Pexels etiket vermiyor; sayfa adresi açıklamayı içeriyor (/video/close-up-of-dates-12345/).
      const tags = (v.url ?? "").replace(/^.*\/video\//, "").replace(/-\d+\/?$/, "").replace(/-/g, " ");
      out.push({ source: "pexels", id: String(v.id), duration: v.duration, width: f.width, height: f.height, link: f.link, tags });
    }
    return out;
  });
}

async function searchPixabay(query: string, apiKey: string, log: (l: string) => void): Promise<Candidate[]> {
  return cachedSearch(`pixabay-${slug(query)}`, async () => {
    const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&per_page=50&safesearch=true`;
    const data = (await getJson(url, {}, log)) as {
      hits?: { id: number; duration: number; tags?: string; videos?: Record<string, { url: string; width: number; height: number }> }[];
    };
    const out: Candidate[] = [];
    for (const h of data.hits ?? []) {
      const v = h.videos ?? {};
      const f = [v.large, v.medium].find((x) => x && x.url && x.height >= 720);
      if (!f) continue;
      out.push({ source: "pixabay", id: String(h.id), duration: h.duration, width: f.width, height: f.height, link: f.url, tags: h.tags ?? "" });
    }
    return out;
  });
}

async function download(url: string, file: string): Promise<void> {
  if (fs.existsSync(file) && fs.statSync(file).size > 10_000) return;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const tmp = `${file}.${process.pid}.part`;
      fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
      fs.renameSync(tmp, file);
      return;
    } catch (err) {
      if (attempt === 3) throw new Error(`Klip indirilemedi: ${url} (${(err as Error).message})`);
      await sleep(attempt * 3000);
    }
  }
}

function clipFile(c: Candidate): string {
  if (c.source === "own") return c.link;
  return path.join(CACHE_DIR, `${c.source}-${c.id}-${c.height}.${c.source === "pixabay-img" ? "jpg" : "mp4"}`);
}

/**
 * Pixabay fotoğrafları: video kütüphanesinde olmayan malzemeler (ceviz, zencefil, tahin…)
 * için. Fotoğraf arşivi çok daha büyük ve etiketleri isabetli. Önce dikey fotoğraflar.
 */
async function searchPixabayImages(query: string, apiKey: string, log: (l: string) => void): Promise<Candidate[]> {
  return cachedSearch(`pixabayimg-${slug(query)}`, async () => {
    const out: Candidate[] = [];
    for (const orientation of ["vertical", "horizontal"]) {
      const url = `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=photo&orientation=${orientation}&per_page=40&safesearch=true&order=popular`;
      const data = (await getJson(url, {}, log)) as {
        hits?: { id: number; tags?: string; largeImageURL?: string; imageWidth: number; imageHeight: number }[];
      };
      for (const h of data.hits ?? []) {
        if (!h.largeImageURL) continue;
        // largeImageURL en fazla 1280 px; oranı koru.
        const k = 1280 / Math.max(h.imageWidth, h.imageHeight);
        const w = Math.round(h.imageWidth * Math.min(1, k));
        const hh = Math.round(h.imageHeight * Math.min(1, k));
        out.push({ source: "pixabay-img", id: String(h.id), duration: 999, width: w, height: hh, link: h.largeImageURL, tags: h.tags ?? "" });
      }
      if (out.length >= 10) break;
    }
    return out;
  });
}

/** Arşiv: daha önce indirilmiş ve etiketi bilinen klipler (v2 arama önbelleğinden). */
function libraryClips(): Candidate[] {
  const byKey = new Map<string, Candidate>();
  let files: string[] = [];
  try {
    files = fs.readdirSync(SEARCH_DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  for (const f of files) {
    try {
      for (const c of JSON.parse(fs.readFileSync(path.join(SEARCH_DIR, f), "utf8")) as Candidate[]) {
        const key = `${c.source}:${c.id}`;
        if (byKey.has(key)) continue;
        const file = clipFile(c);
        if (fs.existsSync(file) && fs.statSync(file).size > 10_000) byKey.set(key, c);
      }
    } catch {
      // bozuk önbellek dosyası
    }
  }
  return [...byKey.values()];
}

/** Uygun adaylar arasından en iyisi: dikey ve yeterince uzun önde, çok kullanılan geride. */
function bestOf(cands: Candidate[], minDuration: number, usedInReel: Set<string>, recent: Set<string>): Candidate | null {
  const counts = new Map<string, number>();
  for (const k of usedLog()) counts.set(k, (counts.get(k) ?? 0) + 1);
  let best: { c: Candidate; score: number } | null = null;
  for (const c of cands) {
    const key = `${c.source}:${c.id}`;
    if (usedInReel.has(key) || recent.has(key)) continue;
    const score =
      (c.duration >= Math.min(minDuration, 6) ? 1 : 0) +
      (c.height > c.width ? 0.6 : 0) -
      0.1 * (counts.get(key) ?? 0);
    if (!best || score > best.score) best = { c, score };
  }
  return best?.c ?? null;
}

/** Kendi klasördeki klipler: dosya adı (ve alt klasör adı) etiket olarak kullanılır. */
function ownClips(dir: string): Candidate[] {
  const out: Candidate[] = [];
  const walk = (d: string, prefix: string) => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, `${prefix} ${e.name}`);
      else if (/\.(mp4|mov|m4v)$/i.test(e.name)) {
        const tags = `${prefix} ${e.name.replace(/\.[^.]+$/, "")}`.replace(/[-_]+/g, " ").trim().split(/\s+/).join(", ");
        out.push({ source: "own", id: path.relative(dir, full), duration: 8, width: 1080, height: 1920, link: full, tags });
      }
    }
  };
  walk(dir, "");
  return out;
}

/** Subject'in tüm kelimeleri etiketlerin herhangi bir yerinde (kendi arşivde sıra önemsiz). */
function matchesSubjectAnywhere(c: Candidate, subject: string): boolean {
  const have = new Set(words(c.tags || ""));
  return words(subject).every((w) => have.has(w));
}

export interface StockOptions {
  pexelsKey?: string;
  pixabayKey?: string;
  /** Hiçbir sorgu eşleşmezse denenen güvenli genel sorgular (eşleşme şartı aranmaz). */
  fallbackQueries: string[];
  log: (l: string) => void;
  /** Aynı klip en az kaç kullanım sonra tekrar çıkabilir (varsayılan 30 ≈ 3 reel). */
  reuseGap?: number;
  /** false ise önce arşive bakılmaz. */
  libraryFirst?: boolean;
  /** Kendi klip klasörün: dosya adı etiket sayılır (örn. "walnut kernels bowl.mp4"). */
  ownClipsDir?: string;
}

/**
 * Bir sahne için klip bulur. Klip, ancak etiketlerinde sahnenin ana öğesi
 * (subject, örn. "date fruit", "walnut", "rose hip") geçiyorsa kabul edilir;
 * böylece "dates" araması takvim/sevgili videosu, "bowl" kelimesi limon klibi getirmez.
 * Sıra: arşiv (subject eşleşen) → API: tam sorgu → subject tek başına → güvenli genel sorgular.
 */
export async function findClip(
  query: string,
  subject: string,
  minDuration: number,
  usedInReel: Set<string>,
  opts: StockOptions,
  kind: "ingredient" | "body" | "lifestyle" = "ingredient"
): Promise<StockClip> {
  const recent = recentlyUsed(opts.reuseGap ?? 30);
  const subj = subject.trim() || query.trim().split(/\s+/)[0];
  const ok = (c: Candidate) => (kind === "ingredient" ? matchesSubject(c, subj) : matchesLoose(c, subj));

  // 0) Kendi klip arşivin (Flow/Veo ile ürettiğin ya da çektiğin klipler) her zaman önce.
  if (opts.ownClipsDir) {
    const own = ownClips(opts.ownClipsDir).filter((c) => matchesLoose(c, subj) && (kind !== "ingredient" || matchesSubjectAnywhere(c, subj)));
    const pick = bestOf(own, minDuration, usedInReel, recent) ?? bestOf(own, minDuration, usedInReel, new Set());
    if (pick) return useCandidate(pick, usedInReel, `${query} [kendi arşivin, ${subj}]`, opts);
  }

  if (opts.libraryFirst !== false) {
    const pick = bestOf(libraryClips().filter(ok), minDuration, usedInReel, recent);
    if (pick) return useCandidate(pick, usedInReel, `${query} [arşiv, ${subj}]`, opts);
  }

  const providers = (q: string): (() => Promise<Candidate[]>)[] => {
    const p: (() => Promise<Candidate[]>)[] = [];
    if (opts.pexelsKey) p.push(() => searchPexels(q, opts.pexelsKey!, opts.log));
    if (opts.pixabayKey) p.push(() => searchPixabay(q, opts.pixabayKey!, opts.log));
    return p;
  };
  const search = async (q: string): Promise<Candidate[]> => {
    const all: Candidate[] = [];
    for (const run of providers(q)) {
      try {
        all.push(...(await run()));
      } catch (err) {
        opts.log(`Stok arama hatası (${q}): ${(err as Error).message}`);
      }
    }
    return all;
  };

  for (const q of [query, subj].filter((q, i, a) => q && a.indexOf(q) === i)) {
    const found = (await search(q)).filter(ok);
    const pick = bestOf(found, minDuration, usedInReel, recent) ?? bestOf(found, minDuration, usedInReel, new Set());
    if (pick) return useCandidate(pick, usedInReel, `${q} [${subj}]`, opts);
  }

  // Videoda yok: aynı malzemenin Pixabay fotoğrafı (yavaş zoom ile videolaşır).
  if (opts.pixabayKey && kind === "ingredient") {
    for (const q of [query, subj].filter((q, i, a) => q && a.indexOf(q) === i)) {
      let found: Candidate[] = [];
      try {
        found = (await searchPixabayImages(q, opts.pixabayKey, opts.log)).filter(ok);
      } catch (err) {
        opts.log(`Fotoğraf arama hatası (${q}): ${(err as Error).message}`);
      }
      const pick = bestOf(found, minDuration, usedInReel, recent) ?? bestOf(found, minDuration, usedInReel, new Set());
      if (pick) return useCandidate(pick, usedInReel, `${q} [${subj}, fotoğraf]`, opts);
    }
  }

  // Ana öğe hiçbir klipte yok: yanlış öğe göstermektense güvenli genel bir mutfak/doğa klibi.
  for (const q of opts.fallbackQueries) {
    const found = (await search(q)).filter((c) => !offTopic(c, ""));
    const pick = bestOf(found, minDuration, usedInReel, recent) ?? bestOf(found, minDuration, usedInReel, new Set());
    if (pick) {
      opts.log(`Uyarı: "${subj}" içeren klip bulunamadı, genel klip kullanıldı.`);
      return useCandidate(pick, usedInReel, `${q} [yedek]`, opts);
    }
  }
  throw new Error(`Stok video bulunamadı: "${query}" (PIXABAY_API_KEY/PEXELS_API_KEY doğru mu?)`);
}

async function useCandidate(c: Candidate, usedInReel: Set<string>, label: string, opts: StockOptions): Promise<StockClip> {
  const key = `${c.source}:${c.id}`;
  usedInReel.add(key);
  markUsed(key);
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = clipFile(c);
  if (c.source !== "own") await download(c.link, file);
  opts.log(`Klip: ${label} → ${c.source} #${c.id} (${c.width}×${c.height}, ${c.duration} sn) etiketler: ${c.tags.slice(0, 80)}`);
  return { source: c.source, id: c.id, file, duration: c.duration, width: c.width, height: c.height, url: c.link };
}

// ---------------------------------------------------------------- zamanlama

export interface Segment {
  start: number;
  end: number;
  query: string;
  subject: string;
  kind: "ingredient" | "body" | "lifestyle";
  /** CTA bölümü mü? */
  cta?: boolean;
}

/**
 * Sahneleri ses kelime zamanlarına oturtur. Sahnelerin kelime sayıları
 * seslendirme kelimelerine oranlanır (ai33 bazı kelimeleri birleştirip
 * ayırabildiği için birebir eşleşme aranmaz). Son bölüm CTA'dır.
 */
export function planSegments(plan: ReelPlan, words: WordTiming[], ctaText: string, totalDur: number): Segment[] {
  const shotCounts = plan.shots.map((s) => countWords(s.say));
  const scriptWords = shotCounts.reduce((a, b) => a + b, 0);
  const ctaWords = countWords(ctaText);
  const W = words.length;
  // Seslendirmedeki script kelimesi sayısı (CTA'yı oranla ayır).
  const voWords = Math.max(1, Math.min(W - 1, Math.round((W * scriptWords) / (scriptWords + ctaWords))));
  const startAt = (idx: number) => (idx <= 0 ? 0 : words[Math.min(idx, W - 1)].start);

  const segs: Segment[] = [];
  let cum = 0;
  for (let i = 0; i < plan.shots.length; i++) {
    const a = Math.round((cum * voWords) / scriptWords);
    cum += shotCounts[i];
    const b = Math.round((cum * voWords) / scriptWords);
    segs.push({ start: startAt(a), end: startAt(b), query: plan.shots[i].query, subject: plan.shots[i].subject, kind: plan.shots[i].kind ?? "ingredient" });
  }
  const ctaStart = startAt(voWords);
  segs[segs.length - 1].end = ctaStart;
  segs.push({ start: ctaStart, end: totalDur, query: plan.ctaQuery, subject: plan.ctaSubject || plan.shots[0].subject, kind: "ingredient", cta: true });

  // Çok kısa (<1.2 sn) sahneleri bir öncekine kat; ilk sahne 0'dan başlar.
  const merged: Segment[] = [];
  for (const s of segs) {
    const prev = merged[merged.length - 1];
    if (prev && !s.cta && s.end - s.start < 1.2) prev.end = s.end;
    else merged.push({ ...s });
  }
  merged[0].start = 0;
  for (let i = 1; i < merged.length; i++) merged[i].start = merged[i - 1].end;
  return merged;
}

// ---------------------------------------------------------------- altyazı (ASS)

function assTime(t: number): string {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${h}:${p(m)}:${p(s)}.${p(c)}`;
}

function assEscape(text: string): string {
  return text.replace(/\\/g, "").replace(/[{}]/g, "").replace(/\n/g, " ");
}

const upper = (t: string) => t.toLocaleUpperCase("tr-TR");

/**
 * Ortada 1–3 kelimelik gruplar; konuşulan kelime sarı. Üstte sabit başlık,
 * CTA bölümünde "KAYDET" kartı.
 */
export function buildReelAss(p: {
  words: WordTiming[];
  title: string;
  totalDur: number;
  ctaStart: number;
  ctaCard: string;
}): string {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${REEL_W}
PlayResY: ${REEL_H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Montserrat Black,96,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,8,4,5,70,70,0,1
Style: Title,Montserrat Black,84,&H00151515,&H00FFFFFF,&H0000D7FF,&H64000000,0,0,0,0,100,100,1,0,3,22,0,8,80,80,250,1
Style: Card,Montserrat Black,78,&H00151515,&H00FFFFFF,&H0000D7FF,&H64000000,0,0,0,0,100,100,1,0,3,24,0,2,80,80,520,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const events: string[] = [];
  const ev = (start: number, end: number, style: string, text: string, layer = 0) =>
    events.push(`Dialogue: ${layer},${assTime(start)},${assTime(end)},${style},,0,0,0,,${text}`);

  // Üst başlık: video boyunca, ilk 0.3 sn'de büyüyerek gelir.
  ev(0, p.totalDur, "Title", `{\\fad(200,0)\\t(0,300,\\fscx100\\fscy100)\\fscx85\\fscy85}${assEscape(upper(p.title))}`, 2);

  // Kelime grupları: en fazla 3 kelime / 18 karakter, noktalama sonunda böl.
  const groups: WordTiming[][] = [];
  let g: WordTiming[] = [];
  for (const w of p.words) {
    g.push(w);
    const len = g.map((x) => x.word).join(" ").length;
    if (/[.,!?;:]$/.test(w.word) || g.length >= 3 || len >= 18) {
      groups.push(g);
      g = [];
    }
  }
  if (g.length) groups.push(g);

  for (let gi = 0; gi < groups.length; gi++) {
    const grp = groups[gi];
    const nextStart = gi + 1 < groups.length ? groups[gi + 1][0].start : p.totalDur;
    // Gruplar arasındaki kısa boşlukta yazı ekranda kalsın.
    const groupEnd = nextStart - grp[grp.length - 1].end < 0.6 ? nextStart : grp[grp.length - 1].end + 0.25;
    for (let wi = 0; wi < grp.length; wi++) {
      const s = wi === 0 ? grp[0].start : grp[wi].start;
      const e = wi + 1 < grp.length ? grp[wi + 1].start : groupEnd;
      if (e <= s) continue;
      const text = grp
        .map((w, k) => {
          const t = assEscape(upper(w.word.replace(/[,;:]$/, "")));
          return k === wi ? `{\\c&H0000E5FF&}${t}{\\c&H00FFFFFF&}` : t;
        })
        .join(" ");
      const pop = wi === 0 ? "{\\fscx92\\fscy92\\t(0,90,\\fscx100\\fscy100)}" : "";
      ev(s, e, "Sub", pop + text, 1);
    }
  }

  // CTA kartı.
  if (p.ctaStart < p.totalDur) {
    ev(p.ctaStart, p.totalDur, "Card", `{\\fad(250,0)}${assEscape(upper(p.ctaCard))}`, 2);
  }
  return header + events.join("\n") + "\n";
}

/** Kapak: ortada kutulu büyük başlık. */
export function buildCoverAss(title: string): string {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${REEL_W}
PlayResY: ${REEL_H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cover,Montserrat Black,120,&H00151515,&H00FFFFFF,&H0000D7FF,&H64000000,0,0,0,0,100,100,1,0,3,30,0,5,90,90,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:10.00,Cover,,0,0,0,,${assEscape(upper(title))}
`;
}

// ---------------------------------------------------------------- render

function ff(ffmpegPath: string, args: string[], cwd: string): void {
  const res = spawnSync(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`ffmpeg hatası: ${(res.stderr || "").slice(-1200)}`);
}

/** Klibi sahne süresine kırpar, 1080×1920'ye doldurur (sessiz ara dosya). */
export function renderSegment(p: {
  ffmpegPath: string;
  clip: StockClip;
  duration: number;
  out: string;
  cwd: string;
  dim?: boolean;
}): void {
  const frames = Math.max(1, Math.round(p.duration * REEL_FPS));
  if (p.clip.source === "pixabay-img") {
    // Fotoğraf: dikeye doldur, sahne boyunca %0'dan %10'a yavaş zoom (Ken Burns).
    const zoomStep = (0.1 / frames).toFixed(6);
    const vfImg = [
      `scale=${REEL_W * 2}:${REEL_H * 2}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${REEL_W * 2}:${REEL_H * 2}`,
      `zoompan=z='min(zoom+${zoomStep},1.1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${REEL_W}x${REEL_H}:fps=${REEL_FPS}`,
      "setsar=1",
      p.dim ? "eq=brightness=-0.16:saturation=0.85" : "eq=brightness=-0.03:saturation=1.05",
      "format=yuv420p",
    ].join(",");
    ff(
      p.ffmpegPath,
      ["-i", p.clip.file, "-vf", vfImg, "-frames:v", String(frames), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", String(REEL_FPS), p.out],
      p.cwd
    );
    return;
  }
  const loop = p.clip.duration < p.duration + 0.3;
  // Uzun kliplerde baştaki geçişten kaçınmak için hafif ileriden başla.
  const ss = loop ? 0 : Math.min(1.5, Math.max(0, (p.clip.duration - p.duration) / 3));
  const vf = [
    `scale=${REEL_W}:${REEL_H}:force_original_aspect_ratio=increase:flags=bicubic`,
    `crop=${REEL_W}:${REEL_H}`,
    "setsar=1",
    `fps=${REEL_FPS}`,
    p.dim ? "eq=brightness=-0.16:saturation=0.85" : "eq=brightness=-0.05:saturation=1.06",
    "format=yuv420p",
  ].join(",");
  ff(
    p.ffmpegPath,
    [
      ...(loop ? ["-stream_loop", "-1"] : []),
      "-ss",
      ss.toFixed(2),
      "-i",
      p.clip.file,
      "-an",
      "-vf",
      vf,
      "-frames:v",
      String(frames),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-r",
      String(REEL_FPS),
      p.out,
    ],
    p.cwd
  );
}

/**
 * Ara klipleri birleştirir, altyazıyı yakar, sesi ekler; kapak üretir.
 * editDir içinde göreli yollarla çalışır (boşluklu yollar filtre kaçışını bozmasın).
 */
export function composeReel(p: {
  ffmpegPath: string;
  editDir: string;
  segmentFiles: string[];
  voicePath: string;
  totalDur: number;
  ass: string;
  coverAss: string;
  outFile: string;
  coverFile: string;
}): void {
  const fontsDir = path.join(p.editDir, "fonts");
  fs.mkdirSync(fontsDir, { recursive: true });
  for (const f of fs.readdirSync(path.join(PROJECT_ROOT, "assets", "fonts"))) {
    if (f.endsWith(".ttf")) fs.copyFileSync(path.join(PROJECT_ROOT, "assets", "fonts", f), path.join(fontsDir, f));
  }
  fs.writeFileSync(path.join(p.editDir, "reel.ass"), p.ass);
  fs.writeFileSync(path.join(p.editDir, "cover.ass"), p.coverAss);
  fs.writeFileSync(
    path.join(p.editDir, "concat.txt"),
    p.segmentFiles.map((f) => `file '${path.basename(f)}'`).join("\n")
  );
  fs.copyFileSync(p.voicePath, path.join(p.editDir, "voice.mp3"));

  ff(p.ffmpegPath, ["-f", "concat", "-safe", "0", "-i", "concat.txt", "-c", "copy", "base.mp4"], p.editDir);
  ff(
    p.ffmpegPath,
    [
      "-i",
      "base.mp4",
      "-i",
      "voice.mp3",
      "-filter_complex",
      `[0:v]subtitles=reel.ass:fontsdir=fonts[v];[1:a]apad,loudnorm=I=-14:TP=-1.5:LRA=11[a]`,
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-t",
      p.totalDur.toFixed(2),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      "final.mp4",
    ],
    p.editDir
  );
  ff(
    p.ffmpegPath,
    ["-ss", "0.8", "-i", path.basename(p.segmentFiles[0]), "-frames:v", "1", "-vf", "subtitles=cover.ass:fontsdir=fonts", "-q:v", "2", "cover.jpg"],
    p.editDir
  );
  fs.mkdirSync(path.dirname(p.outFile), { recursive: true });
  fs.copyFileSync(path.join(p.editDir, "final.mp4"), p.outFile);
  fs.copyFileSync(path.join(p.editDir, "cover.jpg"), p.coverFile);
}

// ---------------------------------------------------------------- görsel kontrol

/**
 * Her sahnenin ortasından bir kare alıp numaralı bir kontrol sayfası (contact sheet)
 * yapar: edit/qa.jpg. Claude bu sayfaya bakıp ana öğeyi göstermeyen sahneleri işaretler.
 */
export function buildQaSheet(p: { ffmpegPath: string; editDir: string; segmentFiles: string[]; durations: number[] }): string {
  const fontsDir = path.join(p.editDir, "fonts");
  fs.mkdirSync(fontsDir, { recursive: true });
  const font = path.join(PROJECT_ROOT, "assets", "fonts", "Montserrat-Black.ttf");
  fs.copyFileSync(font, path.join(fontsDir, "Montserrat-Black.ttf"));
  for (const f of fs.readdirSync(p.editDir)) if (/^qa_\d+\.jpg$/.test(f)) fs.rmSync(path.join(p.editDir, f));
  p.segmentFiles.forEach((seg, i) => {
    const t = Math.max(0, (p.durations[i] ?? 2) / 2);
    ff(
      p.ffmpegPath,
      [
        "-ss", t.toFixed(2), "-i", path.basename(seg), "-frames:v", "1",
        "-vf", `scale=360:640,drawbox=x=0:y=0:w=90:h=70:color=black@0.7:t=fill,drawtext=fontfile=fonts/Montserrat-Black.ttf:text='${i}':fontcolor=yellow:fontsize=54:x=18:y=8`,
        "-q:v", "3", `qa_${String(i).padStart(2, "0")}.jpg`,
      ],
      p.editDir
    );
  });
  const cols = 5;
  const rows = Math.ceil(p.segmentFiles.length / cols);
  ff(
    p.ffmpegPath,
    ["-start_number", "0", "-i", "qa_%02d.jpg", "-vf", `tile=${cols}x${rows}:padding=6:color=white`, "-frames:v", "1", "-q:v", "3", "qa.jpg"],
    p.editDir
  );
  return path.join(p.editDir, "qa.jpg");
}

export function reelQaPrompt(p: { sheet: string; out: string; topic: string; subjects: { i: number; subject: string; say: string; kind?: string }[] }): string {
  return `Bir Instagram reel'inin stok video sahnelerini kontrol et. Konu: ${p.topic}

Önce şu görseli Read aracıyla aç: ${p.sheet}
Görselde numaralı kareler var (sol üstteki sarı numara). Her kare bir sahnenin ortasından alınmış.

Her sahnede görünmesi gereken ana öğe ve o sırada okunan cümle:
${p.subjects.map((s) => `${s.i} [${s.kind ?? "ingredient"}]: ${s.subject} — "${s.say}"`).join("\n")}

Sahne türleri: [ingredient] malzeme sahnesi; [body] 3D insan vücudu/organ/hücre animasyonu; [lifestyle] mutlu, sağlıklı insan (spor, uyku, gülümseme).
[body] sahnede herhangi bir anatomi/organ/hücre animasyonu, [lifestyle] sahnede sağlıklı yaşam havası taşıyan bir insan görüntüsü yeterlidir; birebir eşleşme arama.

Bir [ingredient] sahne şu durumlarda KÖTÜ sayılır:
- Ana öğe karede açıkça görünmüyor ya da başka bir şey öne çıkıyor (örn. zencefil yerine kedi, ceviz yerine sincap, bal yerine arı, hurma yerine alakasız bir nesne).
- Yemek/mutfak/içecek bağlamı yok (orman, pazar yeri, hayvan, Noel süsü, animasyon, kolaj).
- Kare bozuk, simsiyah ya da tamamen bulanık.
Her türde KÖTÜ: hayvan, Noel süsü, fabrika/laboratuvar, kolaj, alakasız ürün (kahve makinesi, buzdolabı içi), uygunsuz ya da ürkütücü görüntü.
Ana öğe net görünüyorsa sahne İYİDİR; mükemmel olması gerekmez. Sadece belirgin hataları işaretle.

Sonucu şu dosyaya YAZ (geçerli JSON, başka hiçbir şey yazma): ${p.out}
{"bad": [kötü sahne numaraları], "notes": {"numara": "kısa sebep"}}
Hepsi iyiyse {"bad": [], "notes": {}} yaz.`;
}
