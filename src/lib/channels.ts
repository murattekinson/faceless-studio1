import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "./env";

/**
 * Kanal yönetimi: yerleşik 3 kanal (skill'ler tanır) + data/channels.json
 * içindeki özel kanallar. Job.channel serbest string'dir: yerleşik ad
 * ("machineink", "Scamrupt", "What If") veya özel kanal id'si (slug).
 */

export interface CustomChannel {
  /** Slug (küçük harf, tire). Job.channel'da bu değer kullanılır. */
  id: string;
  name: string;
  /** Niş / konu alanı açıklaması. */
  niche: string;
  /** Anlatım tarzı (örn. "belgesel anlatıcı, samimi"). */
  narrationStyle: string;
  /** Görsel dil / palet notları. */
  visualStyle: string;
  /** Script dili; varsayılan "İngilizce". */
  language: string;
  /** İsteğe bağlı ElevenLabs Voice ID. */
  voiceId?: string;
  /** Reels: her videonun sonunda okunan sabit CTA cümlesi (boşsa REELS_CTA). */
  cta?: string;
  /** Reels: CTA bölümünde ekranda çıkan kısa kart yazısı (boşsa REELS_CTA_CARD). */
  ctaCard?: string;
  /** Reels: teslim kök klasörü (örn. Google Drive senkron klasörü). Boşsa Masaüstü/<Kanal> Reels. */
  reelsOutputDir?: string;
  /** Reels: kendi klip arşivin (dosya adları etiket). Malzeme sahnelerinde önce buraya bakılır. */
  ownClipsDir?: string;
  /** Uzun video işlerinde dikey reel üretilsin mi? false ise reel atlanır (varsayılan: true). */
  reels?: boolean;
  /** Ekonomi modu: kurgu Sonnet ile, sahneler 6–10 sn, tek tur / en fazla 2 alt ajanla kontrol. */
  economy?: boolean;
}

export interface ChannelListItem extends Partial<CustomChannel> {
  id: string;
  name: string;
  builtin: boolean;
}

/** Skill'lerin tanıdığı yerleşik kanallar; Job.channel'da ad olarak geçer. */
export const BUILTIN_CHANNELS = ["machineink", "Scamrupt", "What If"] as const;

export const CHANNELS_FILE = path.join(PROJECT_ROOT, "data", "channels.json");

export function readCustomChannels(): CustomChannel[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(CHANNELS_FILE, "utf8"));
    return Array.isArray(parsed) ? (parsed as CustomChannel[]) : [];
  } catch {
    return [];
  }
}

function writeCustomChannels(channels: CustomChannel[]): void {
  fs.mkdirSync(path.dirname(CHANNELS_FILE), { recursive: true });
  const tmp = CHANNELS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(channels, null, 2));
  fs.renameSync(tmp, CHANNELS_FILE);
}

/** Yerleşik + özel kanalların birleşik listesi (panel select'i bunu kullanır). */
export function listChannels(): ChannelListItem[] {
  const builtin: ChannelListItem[] = BUILTIN_CHANNELS.map((name) => ({
    id: name,
    name,
    builtin: true,
  }));
  const custom: ChannelListItem[] = readCustomChannels().map((c) => ({
    ...c,
    builtin: false,
  }));
  return [...builtin, ...custom];
}

/** Uzun video işinde reel üretilecek mi? Yalnız özel kanalda reels:false ile kapanır. */
export function reelsEnabled(channel: string): boolean {
  return findCustomChannel(channel)?.reels !== false;
}

/** Kanal ekonomi modunda mı? (özel kanalda economy:true) */
export function economyEnabled(channel: string): boolean {
  return findCustomChannel(channel)?.economy === true;
}

/** Ekonomi modunda kurgu/notlar oturumlarının modeli. */
export const ECONOMY_EDIT_MODEL = "sonnet";
/** Ekonomi modunda bir sahnenin uzun sayılma sınırı (sn). */
export const ECONOMY_MAX_SCENE_SEC = 10;

export function isBuiltinChannel(channel: string): boolean {
  return (BUILTIN_CHANNELS as readonly string[]).includes(channel);
}

/** Özel kanalı id'sine (veya adına) göre bulur; yerleşikler için null döner. */
export function findCustomChannel(idOrName: string): CustomChannel | null {
  const needle = idOrName.trim().toLowerCase();
  return (
    readCustomChannels().find(
      (c) => c.id.toLowerCase() === needle || c.name.trim().toLowerCase() === needle
    ) ?? null
  );
}

/** Kanal birleşik listede var mı? (POST /api/jobs doğrulaması) */
export function isValidChannel(channel: string): boolean {
  return isBuiltinChannel(channel) || findCustomChannel(channel) !== null;
}

export function slugifyChannelId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export class ChannelConflictError extends Error {}
export class ChannelValidationError extends Error {}

/** Yeni özel kanal ekler; ad/niş zorunlu, id slug'dan üretilir, çakışmada hata. */
export function addCustomChannel(input: {
  name?: string;
  niche?: string;
  narrationStyle?: string;
  visualStyle?: string;
  language?: string;
  voiceId?: string;
  cta?: string;
}): CustomChannel {
  const name = (input.name ?? "").trim();
  const niche = (input.niche ?? "").trim();
  if (!name) throw new ChannelValidationError("Kanal adı zorunlu.");
  if (!niche) throw new ChannelValidationError("Niş (konu alanı) zorunlu.");

  const id = slugifyChannelId(name);
  if (!id) throw new ChannelValidationError("Kanal adından geçerli bir id üretilemedi.");

  const builtinSlugs = BUILTIN_CHANNELS.map((n) => slugifyChannelId(n));
  const custom = readCustomChannels();
  const taken =
    builtinSlugs.includes(id) ||
    (BUILTIN_CHANNELS as readonly string[]).some((n) => n.toLowerCase() === name.toLowerCase()) ||
    custom.some((c) => c.id === id || c.name.trim().toLowerCase() === name.toLowerCase());
  if (taken) {
    throw new ChannelConflictError(`Bu adla/id ile bir kanal zaten var: ${id}`);
  }

  const channel: CustomChannel = {
    id,
    name,
    niche,
    narrationStyle: (input.narrationStyle ?? "").trim(),
    visualStyle: (input.visualStyle ?? "").trim(),
    language: (input.language ?? "").trim() || "İngilizce",
    ...(input.voiceId?.trim() ? { voiceId: input.voiceId.trim() } : {}),
    ...(input.cta?.trim() ? { cta: input.cta.trim() } : {}),
  };
  writeCustomChannels([...custom, channel]);
  return channel;
}

/**
 * Ses kimliği önceliği: özel kanalın voiceId'si → yerleşik kanal env değişkeni
 * → ELEVENLABS_VOICE_ID.
 */
export function voiceIdForChannel(env: Record<string, string>, channel: string): string {
  const custom = findCustomChannel(channel);
  if (custom?.voiceId) return custom.voiceId;

  const byBuiltin: Record<string, string | undefined> = {
    machineink: env.ELEVENLABS_VOICE_MACHINEINK,
    Scamrupt: env.ELEVENLABS_VOICE_SCAMRUPT,
    "What If": env.ELEVENLABS_VOICE_WHATIF,
  };
  return byBuiltin[channel] || env.ELEVENLABS_VOICE_ID || "";
}

/**
 * Özel kanal için prompt'a eklenecek profil bloğu; yerleşik kanalda boş string
 * (davranış değişmez).
 */
export function channelProfilePrompt(channel: string): string {
  const custom = findCustomChannel(channel);
  if (!custom) return "";
  const lines = [
    `Kanal adı: ${custom.name}`,
    `Niş / konu alanı: ${custom.niche}`,
    custom.narrationStyle ? `Anlatım tarzı: ${custom.narrationStyle}` : "",
    custom.visualStyle ? `Görsel dil / palet: ${custom.visualStyle}` : "",
    `Script dili: ${custom.language || "İngilizce"}`,
  ].filter(Boolean);
  return `Bu kanal skill'de tanımlı değil; şu profille çalış:
${lines.map((l) => `- ${l}`).join("\n")}
Skill'in genel kuralları (kaynak zorunluluğu, yapı, CTA, doğruluk, telif) bu kanal için de aynen geçerli; yalnızca kanal kimliğini yukarıdaki profilden al.
Görsel dil, altyazı, bileşen ve ses efekti konusunda profil skill ile çelişirse PROFİL geçerlidir (profil bir bileşeni yasaklıyorsa skill'de hazır bileşen olarak geçse de kullanma).`;
}
