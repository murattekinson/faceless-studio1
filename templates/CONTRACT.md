# Kurgu klasörü sözleşmesi (runner ↔ Claude)

Runner (`scripts/run-job.ts`) render, miks, önizleme, reel, thumbnail ve teslim adımlarını kendisi yapar.
Claude'un işi: sahneleri, reel seçimini ve thumbnail tasarımını yazmak ve kare kare kontrol etmek.

## Runner'ın hazırladığı dosyalar (edit/ içinde)
- `words.js`: `window.WORDS=[{w,s,e}]; window.DUR=<ses süresi>` (alignment.json'dan). Yeniden üretme.
- `job.js`: `window.JOB={brand, kicker, intro, reelTag}`. `kicker` chapter kartının üst satırı, `intro` ilk chapter'dan önce HUD'da görünen ad, `reelTag` reel üst etiketi. Konuya göre DÜZENLE.
- `photos.js`: `window.PHOTOS={}` (fotoğraf yoksa böyle kalır; `tools/photos.py` yeniden yazar).
- Kanal şablonu varsa: `engine.js`, `lib.js`, `style.css`, `index.html`, `reel.html`, `tools/`, `node_modules` (sembolik bağ).

## Claude'un yazdığı dosyalar
- `scenes.js`: sahne listesi (SC/BP/P/... ve CH ile chapter'lar).
- `lib2.js`: bu videoya özel çizim yardımcıları (gerekirse).
- `reels.json`: TAM 4 öğe, `[{"a":sn,"b":sn,"hook":"HTML kanca (<em> vurgu, <br>)"}]`, her biri 30–50 sn, `b <= DUR`.
- `thumbs.html`: 1280×720; her varyant `<div class="t" id="t1">…`; `window.show(id)` ve `window.READY=true` tanımlı.
- Fotoğraf kullanılırsa `photos_raw/` + `photos/` + `photos.js` (`tools/search.py`, `tools/fetch.py`, `tools/photos.py`).

## Sayfa sözleşmesi (şablonsuz kanalda motoru yazarken de geçerli)
- `index.html` 1920×1080; `window.render(t)` deterministik; yüklenince `finalize()` ve `window.READY=true`.
- `finalize()` sonrası: `window.SFX=[{k,t,g}]` (k ∈ `tools/audio.py` GEN anahtarları), `window.SCN_INFO`, global `CHAPTERS=[{title,t}]`, `window.DIAG={missing,scenes,long}`.
- `reel.html` 1080×1920; `job.js`, `words.js`, `reels.js` (runner `reels.json`'dan yazar: `window.REELS`) yükler; `?r=<i>` ile reel seçilir; `window.renderReel(rt)`.
- Şablonsuz kanalda `pipeline.json` yazılabilir: `{"deliverArgs":[...ffmpeg video argümanları], "reelArgs":[...]}` (piksel art'ta hqdn3d yok, crf 20).

## Araçlar (edit/ içinden çalıştır)
- `node tools/dump.js` → `sfx.json`; DIAG ve PAGEERR satırını yazar.
- `node tools/still.js index.html 12.5 40 ...` → `prev/<t>.jpg` (DIAG + hataları yazar).
- `python3 tools/sheet.py cs/sheet1.jpg prev/a.jpg prev/b.jpg ...` → 3 sütunlu contact sheet (640×360 hücre).
- `W=1080 H=1920 FN=renderReel Q='?r=0' PFX=r0_ node tools/still.js reel.html 5 20` → reel karesi (önce runner'ın yazdığı gibi `reels.js` gerekir; `reels.json`'dan kendin üret: `window.REELS=<json>;`).
- `node tools/thumbs.js` → `thumbs/<id>.png`.
- `python3 tools/search.py "sorgu"` / `python3 tools/fetch.py key=File:Ad.jpg ...` / `python3 tools/photos.py`.
