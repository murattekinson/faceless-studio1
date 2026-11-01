import fs from "node:fs";
import path from "node:path";

// Hem Next dev/start hem run-job süreci proje kökünden başlatılır.
export const PROJECT_ROOT = process.cwd();

/**
 * .env.local dosyasını okur. run-job ayrı bir node süreci olarak çalıştığı
 * için Next'in env yüklemesine güvenemeyiz; burada kendimiz okuruz.
 * Dosya her istekte taze okunur ve process.env'e göre önceliklidir:
 * böylece anahtar sonradan yazılınca sunucuyu yeniden başlatmak gerekmez.
 */
export function loadEnvLocal(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) result[k] = v;
  }
  const file = path.join(PROJECT_ROOT, ".env.local");
  if (fs.existsSync(file)) {
    for (const rawLine of fs.readFileSync(file, "utf8").split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      result[key] = value;
    }
  }
  return result;
}

export type Channel = "machineink" | "Scamrupt" | "What If";

export const CHANNELS: Channel[] = ["machineink", "Scamrupt", "What If"];

export function voiceIdForChannel(env: Record<string, string>, channel: Channel): string {
  const byChannel: Record<Channel, string | undefined> = {
    machineink: env.ELEVENLABS_VOICE_MACHINEINK,
    Scamrupt: env.ELEVENLABS_VOICE_SCAMRUPT,
    "What If": env.ELEVENLABS_VOICE_WHATIF,
  };
  return byChannel[channel] || env.ELEVENLABS_VOICE_ID || "";
}
