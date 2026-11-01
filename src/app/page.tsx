"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type JobStep = "script" | "tts" | "edit" | "check";
type JobStatus = "running" | "done" | "failed";

interface Job {
  id: string;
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

const STATUS_LABEL: Record<JobStatus, string> = {
  running: "Çalışıyor",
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
};

export default function Home() {
  const [channel, setChannel] = useState("Scamrupt");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState("10");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [showChannelForm, setShowChannelForm] = useState(false);
  const [channelForm, setChannelForm] = useState({ ...EMPTY_CHANNEL_FORM });
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelError, setChannelError] = useState("");

  const [jobs, setJobs] = useState<Job[]>([]);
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

  async function submit() {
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

  const job = detail?.job;
  const anyRunning = jobs.some((j) => j.status === "running");
  const stepIndex = job ? STEPS.findIndex((s) => s.key === job.step) : -1;

  return (
    <main>
      <h1>Faceless Studio</h1>
      <p className="subtitle">
        Konu gir; script, ElevenLabs seslendirme, uzun video, 4 reel ve yayın notları masaüstüne
        kaydedilir. Aynı anda tek iş çalışır, onay beklemez.
      </p>

      <div className="card">
        <h2>Yeni video</h2>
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
          <div className="field-topic">
            <label>Konu</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder='Örn: "The collapse of FTX" veya "Concorde neden emekli oldu"'
              onKeyDown={(e) => {
                if (e.key === "Enter" && !submitting && !anyRunning) submit();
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
        </div>
        <button onClick={submit} disabled={submitting || anyRunning || topic.trim().length < 3}>
          {anyRunning ? "Bir iş zaten çalışıyor…" : submitting ? "Başlatılıyor…" : "Üret"}
        </button>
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
            Kanal: <b>{job.channel}</b> · Hedef süre: <b>{job.durationMinutes} dk</b>
          </div>
          <div className="steps">
            {STEPS.map((s, i) => {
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

          {job.status === "failed" && (
            <>
              <div className="error-box">{job.error ?? "Bilinmeyen hata."}</div>
              <p>
                <button className="secondary" onClick={() => resume(job.id)} disabled={anyRunning}>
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
                {j.topic} <span style={{ color: "var(--muted)" }}>· {j.channel}</span>
              </span>
              <span className={`badge ${j.status}`}>{STATUS_LABEL[j.status]}</span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
