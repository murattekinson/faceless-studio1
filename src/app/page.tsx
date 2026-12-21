"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type JobStep = "script" | "tts" | "edit" | "check";
type JobStatus = "queued" | "running" | "paused" | "done" | "failed";
type JobKind = "long" | "reel";

interface Job {
  id: string;
  kind?: JobKind;
  channel: string;
  topic: string;
  durationMinutes: number;
  step: JobStep;
  status: JobStatus;
  error?: string;
  createdAt: string;
  outputDir: string;
}

const STEPS: { key: JobStep; label: string }[] = [
  { key: "script", label: "1. Script" },
  { key: "tts", label: "2. Seslendirme + SRT" },
  { key: "edit", label: "3. Video + Reels" },
  { key: "check", label: "4. Teslim" },
];

const REEL_STEPS: { key: JobStep; label: string }[] = [
  { key: "script", label: "1. Script" },
  { key: "tts", label: "2. Seslendirme (ai33)" },
  { key: "edit", label: "3. Stok video + altyazı" },
  { key: "check", label: "4. Teslim" },
];

const STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Sırada",
  running: "Çalışıyor",
  paused: "Durduruldu",
  done: "Bitti",
  failed: "Hata",
};

interface ChannelItem {
  id: string;
  name: string;
  builtin: boolean;
  niche?: string;
  narrationStyle?: string;
  visualStyle?: string;
  language?: string;
  voiceId?: string;
}

const BUILTIN_LABEL: Record<string, string> = {
  machineink: "machineink (makine & mühendislik)",
  Scamrupt: "Scamrupt (çöküş & skandal)",
  "What If": "What If (piksel art)",
};

const EMPTY_CHANNEL_FORM = {
  name: "",
  niche: "",
  narrationStyle: "",
  visualStyle: "",
  language: "İngilizce",
  voiceId: "",
  cta: "",
};

export default function Home() {
  const [channel, setChannel] = useState("Scamrupt");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState("10");
  const [mode, setMode] = useState<JobKind>("long");
  const [reelTopics, setReelTopics] = useState("");
  const [maxReels, setMaxReels] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [showChannelForm, setShowChannelForm] = useState(false);
  const [channelForm, setChannelForm] = useState({ ...EMPTY_CHANNEL_FORM });
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelError, setChannelError] = useState("");

  const [jobs, setJobs] = useState<Job[]>([]);
  const [maxConcurrent, setMaxConcurrent] = useState(2);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    job: Job;
    log: string;
    notes: string | null;
    hasPreview?: boolean;
  } | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const refreshChannels = useCallback(async () => {
    try {
      const res = await fetch("/api/channels");
      const data = await res.json();
      setChannels(data.channels ?? []);
    } catch {
      // sunucu geçici olarak ulaşılamaz; sonraki denemede dolar
    }
  }, []);

  useEffect(() => {
    refreshChannels();
  }, [refreshChannels]);

  const refreshJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs");
      const data = await res.json();
      setJobs(data.jobs ?? []);
      if (typeof data.maxConcurrent === "number") setMaxConcurrent(data.maxConcurrent);
      if (typeof data.maxConcurrentReels === "number") setMaxReels(data.maxConcurrentReels);
      setSelectedId((prev) => prev ?? data.jobs?.[0]?.id ?? null);
    } catch {
      // sunucu geçici olarak ulaşılamaz; sonraki turda dener
    }
  }, []);

  const refreshDetail = useCallback(async () => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(selectedId)}`);
      if (!res.ok) return;
      setDetail(await res.json());
    } catch {
      // yoksay
    }
  }, [selectedId]);

  useEffect(() => {
    refreshJobs();
    const t = setInterval(refreshJobs, 5000);
    return () => clearInterval(t);
  }, [refreshJobs]);

  useEffect(() => {
    refreshDetail();
    const t = setInterval(refreshDetail, 2500);
    return () => clearInterval(t);
  }, [refreshDetail]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [detail?.log]);

  async function submitReels() {
    setFormError("");
    setSubmitting(true);
    try {
      const topics = reelTopics.split("\n").map((t) => t.trim()).filter(Boolean);
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "reel", channel, topics }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Bilinmeyen hata.");
        return;
      }
      setReelTopics("");
      if (data.jobs?.[0]) setSelectedId(data.jobs[0].id);
      await refreshJobs();
    } catch (err) {
      setFormError(`İstek gönderilemedi: ${String(err)}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function submit() {
    if (mode === "reel") return submitReels();
    setFormError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          channel,
          topic,
          durationMinutes: Number(duration) || 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Bilinmeyen hata.");
        return;
      }
      setTopic("");
      setSelectedId(data.job.id);
      await refreshJobs();
    } catch (err) {
      setFormError(`İstek gönderilemedi: ${String(err)}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function addChannel() {
    setChannelError("");
    setChannelSaving(true);
    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(channelForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setChannelError(data.error ?? "Kanal eklenemedi.");
        return;
      }
      setChannelForm({ ...EMPTY_CHANNEL_FORM });
      setShowChannelForm(false);
      await refreshChannels();
      setChannel(data.channel.id);
    } catch (err) {
      setChannelError(`İstek gönderilemedi: ${String(err)}`);
    } finally {
      setChannelSaving(false);
    }
  }

  async function resume(id: string) {
    setFormError("");
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}/resume`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setFormError(data.error ?? "Devam ettirilemedi.");
    await refreshJobs();
    await refreshDetail();
  }

  async function jobAction(id: string, action: "pause" | "continue") {
    setFormError("");
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}/${action}`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setFormError(data.error ?? "İşlem yapılamadı.");
    await refreshJobs();
    await refreshDetail();
  }

  async function cancel(id: string, topic: string) {
    if (!window.confirm(`"${topic}" işi durdurulsun mu? Bitmiş parçalar korunur; sonra "Devam et" ile sürdürebilirsin.`)) return;
    setFormError("");
    const res = await fetch(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setFormError(data.error ?? "İptal edilemedi.");
    await refreshJobs();
    await refreshDetail();
  }

  const job = detail?.job;
  const runningCount = jobs.filter((j) => j.status === "running" && j.kind !== "reel").length;
  const atCapacity = runningCount >= maxConcurrent;
  const reelRunning = jobs.filter((j) => j.status === "running" && j.kind === "reel").length;
  const reelQueued = jobs.filter((j) => j.status === "queued").length;
  const reelTopicCount = reelTopics.split("\n").filter((t) => t.trim().length >= 3).length;
  const jobSteps = job?.kind === "reel" ? REEL_STEPS : STEPS;
  const stepIndex = job ? jobSteps.findIndex((s) => s.key === job.step) : -1;

  return (
    <main>
      <h1>Faceless Studio</h1>
      <p className="subtitle">
        Konu gir; script, ElevenLabs seslendirme, uzun video, 4 reel ve yayın notları masaüstüne
        kaydedilir. Aynı anda en fazla {maxConcurrent} iş çalışır, onay beklemez.
      </p>

      <div className="card">
        <h2>Yeni video</h2>
        <div className="mode-tabs">
          <button className={mode === "long" ? "" : "secondary"} onClick={() => setMode("long")}>
            Uzun video
          </button>
          <button className={mode === "reel" ? "" : "secondary"} onClick={() => setMode("reel")}>
            Reels (stok video)
          </button>
        </div>
        <div className="form-row">
          <div className="field-channel">
            <label>Kanal</label>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {channels.length === 0 && <option value={channel}>{channel}</option>}
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.builtin ? (BUILTIN_LABEL[c.id] ?? c.name) : `${c.name} (özel)`}
                </option>
              ))}
            </select>
          </div>
          {mode === "long" && (<>
          <div className="field-topic">
            <label>Konu</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder='Örn: "The collapse of FTX" veya "Concorde neden emekli oldu"'
              onKeyDown={(e) => {
                if (e.key === "Enter" && !submitting && !atCapacity) submit();
              }}
            />
          </div>
          <div className="field-duration">
            <label>Süre (dk)</label>
            <input
              type="number"
              min={1}
              max={30}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>
          </>)}
        </div>
        {mode === "reel" && (
          <div className="field-topics">
            <label>Konular (her satır bir reel, 40–50 sn)</label>
            <textarea
              rows={7}
              value={reelTopics}
              onChange={(e) => setReelTopics(e.target.value)}
              placeholder={"Maydanoz + bal + limon karışımı, her sabah bir kaşık\nBal + tarçın, sabah aç karnına\nZencefil + limon + bal boğaz karışımı"}
            />
            <p className="status-line">
              Aynı anda {maxReels} reel üretilir, kalanlar sıraya girer. Çıktılar: Masaüstü / &lt;Kanal&gt; Reels /
              &lt;konu&gt;. Şu an {reelRunning} çalışıyor, {reelQueued} sırada.
            </p>
          </div>
        )}
        {mode === "reel" ? (
          <button onClick={submit} disabled={submitting || reelTopicCount === 0}>
            {submitting ? "Sıraya ekleniyor…" : `${reelTopicCount || ""} reel üret`.trim()}
          </button>
        ) : (
        <button onClick={submit} disabled={submitting || atCapacity || topic.trim().length < 3}>
          {atCapacity
            ? `${runningCount}/${maxConcurrent} iş çalışıyor…`
            : submitting
              ? "Başlatılıyor…"
              : runningCount > 0
                ? `Üret (${runningCount}/${maxConcurrent} çalışıyor)`
                : "Üret"}
        </button>
        )}
        {formError && <div className="error-box">{formError}</div>}
      </div>

      <div className="card">
        <h2>Kanallar</h2>
        {channels.map((c) => (
          <div key={c.id} className="history-item" style={{ cursor: "default" }}>
            <span>
              {c.name}
              {!c.builtin && c.niche && (
                <span style={{ color: "var(--muted)" }}> · {c.niche}</span>
              )}
            </span>
            <span className="badge">{c.builtin ? "Yerleşik" : "Özel"}</span>
          </div>
        ))}
        {!showChannelForm ? (
          <p style={{ marginBottom: 0 }}>
            <button className="secondary" onClick={() => setShowChannelForm(true)}>
              Yeni kanal ekle
            </button>
          </p>
        ) : (
          <div style={{ marginTop: 14 }}>
            <div className="form-row">
              <div className="field-channel">
                <label>Kanal adı *</label>
                <input
                  value={channelForm.name}
                  onChange={(e) => setChannelForm({ ...channelForm, name: e.target.value })}
                  placeholder="Örn: Deep Dive History"
                />
              </div>
              <div className="field-topic">
                <label>Niş / konu alanı *</label>
                <input
                  value={channelForm.niche}
                  onChange={(e) => setChannelForm({ ...channelForm, niche: e.target.value })}
                  placeholder="Örn: Antik mühendislik gizemleri"
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field-topic">
                <label>Anlatım tarzı</label>
                <input
                  value={channelForm.narrationStyle}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, narrationStyle: e.target.value })
                  }
                  placeholder='Örn: "belgesel anlatıcı, samimi" veya "ikinci tekil şahıs"'
                />
              </div>
              <div className="field-topic">
                <label>Görsel stil</label>
                <input
                  value={channelForm.visualStyle}
                  onChange={(e) => setChannelForm({ ...channelForm, visualStyle: e.target.value })}
                  placeholder="Örn: koyu zemin, altın vurgu, teknik çizim"
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field-channel">
                <label>Script dili</label>
                <input
                  value={channelForm.language}
                  onChange={(e) => setChannelForm({ ...channelForm, language: e.target.value })}
                  placeholder="İngilizce"
                />
              </div>
              <div className="field-channel">
                <label>ElevenLabs Voice ID (isteğe bağlı)</label>
                <input
                  value={channelForm.voiceId}
                  onChange={(e) => setChannelForm({ ...channelForm, voiceId: e.target.value })}
                  placeholder="Boşsa .env.local'deki varsayılan kullanılır"
                />
              </div>
              <div className="field-channel">
                <label>Reels CTA cümlesi (isteğe bağlı)</label>
                <input
                  value={channelForm.cta}
                  onChange={(e) => setChannelForm({ ...channelForm, cta: e.target.value })}
                  placeholder="Tarifi kaybetmemek için kaydet, yarın sabah başla."
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={addChannel}
                disabled={
                  channelSaving ||
                  channelForm.name.trim().length === 0 ||
                  channelForm.niche.trim().length === 0
                }
              >
                {channelSaving ? "Ekleniyor…" : "Kanalı ekle"}
              </button>
              <button
                className="secondary"
                onClick={() => {
                  setShowChannelForm(false);
                  setChannelError("");
                }}
              >
                Vazgeç
              </button>
            </div>
            {channelError && <div className="error-box">{channelError}</div>}
          </div>
        )}
      </div>

      {job && (
        <div className="card">
          <h2>
            {job.topic}{" "}
            <span className={`badge ${job.status}`}>{STATUS_LABEL[job.status]}</span>
          </h2>
          <div className="status-line">
            Kanal: <b>{job.channel}</b> ·{" "}
            {job.kind === "reel" ? <b>Reel (40–50 sn)</b> : <>Hedef süre: <b>{job.durationMinutes} dk</b></>}
          </div>
          <div className="steps">
            {jobSteps.map((s, i) => {
              let cls = "step";
              if (job.status === "done") cls += " done";
              else if (i < stepIndex) cls += " done";
              else if (i === stepIndex) cls += job.status === "failed" ? " failed" : " active";
              return (
                <span key={s.key} className={cls}>
                  {s.label}
                </span>
              );
            })}
          </div>

          {job.status === "queued" && (
            <p className="job-actions">
              <span className="status-line">Sırada bekliyor; boş kulvar açılınca otomatik başlar.</span>
              <button className="danger" onClick={() => cancel(job.id, job.topic)}>
                Sıradan çıkar
              </button>
            </p>
          )}
          {(job.status === "running" || job.status === "paused") && (
            <p className="job-actions">
              {job.status === "running" ? (
                <button className="secondary" onClick={() => jobAction(job.id, "pause")}>
                  Durdur
                </button>
              ) : (
                <button onClick={() => jobAction(job.id, "continue")}>Kaldığı yerden sürdür</button>
              )}
              <button className="danger" onClick={() => cancel(job.id, job.topic)}>
                İşi iptal et
              </button>
            </p>
          )}
          {job.status === "paused" && (
            <p className="status-line">
              İş kaldığı yerde bekliyor; CPU ve token harcamıyor. Claude adımında uzun süre durdurulursa
              bağlantı kopabilir; o durumda iş hataya düşer ve &quot;Devam et&quot; ile sürdürülür.
            </p>
          )}

          {job.status === "failed" && (
            <>
              <div className="error-box">{job.error ?? "Bilinmeyen hata."}</div>
              <p>
                <button
                  className="secondary"
                  onClick={() => resume(job.id)}
                  disabled={job.kind !== "reel" && atCapacity}
                >
                  Devam et (script ve ses korunur)
                </button>
              </p>
            </>
          )}

          {job.status === "done" && (
            <p className="status-line">
              Teslim klasörü: <span className="output-path">{job.outputDir}</span>
            </p>
          )}

          {detail?.hasPreview && (
            <>
              <h2 style={{ marginTop: 18 }}>Önizleme (ilk ~90 sn)</h2>
              <video
                controls
                preload="metadata"
                src={`/api/jobs/${encodeURIComponent(job.id)}/preview`}
                style={{
                  width: "100%",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "#060610",
                }}
              />
            </>
          )}

          <h2 style={{ marginTop: 18 }}>Log</h2>
          <div className="log" ref={logRef}>
            {detail?.log || "Log bekleniyor…"}
          </div>

          {detail?.notes && (
            <>
              <h2 style={{ marginTop: 18 }}>Yayın notları</h2>
              <div className="notes">{detail.notes}</div>
            </>
          )}
        </div>
      )}

      {jobs.length > 0 && (
        <div className="card">
          <h2>Geçmiş</h2>
          {jobs.map((j) => (
            <div key={j.id} className="history-item" onClick={() => setSelectedId(j.id)}>
              <span>
                {j.kind === "reel" && <span className="badge">Reel</span>} {j.topic}{" "}
                <span style={{ color: "var(--muted)" }}>· {j.channel}</span>
              </span>
              <span className={`badge ${j.status}`}>{STATUS_LABEL[j.status]}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
