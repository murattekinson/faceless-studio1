---
name: "faceless-video-uretim"
description: "Murat'ın faceless YouTube videolarını ElevenLabs MP3(+SRT)'den VFX'li 1080p30 videoya dönüştür (What If kanalı için piksel art); chapter kartları, dikey reels, thumbnail ve yayın metinleriyle birlikte."
---

# Faceless Video Üretimi (Murat)

Murat seslendirmeyi (ElevenLabs MP3, varsa SRT), nişi ve başlıklı senaryo metnini verir; Claude sahneleri kodla çizer, sese kelime kelime senkronlar, efekt/müzik ekler, 1080p 30fps 16:9 MP4 çıkarır ve masaüstüne teslim eder. İstenirse aynı paketten dikey reels, thumbnail ve yayın metinleri (başlık, açıklama, etiket, reels açıklamaları) da üretilir. Senaryoyu ve sesi Murat kendisi hazırlar; senaryoda yazılı olmayan görsel fikirleri (telefon bildirimleri, oyun arayüzü vb.) Claude sahne planına kendisi ekler ve planı kısaca Murat'a anlatır.

## Kanallar
- **machineink**: makine & mühendislik tarihi.
- **Scamrupt**: şirket çöküşü + dolandırıcılık/skandal. Hedef kitle 18–35; çok eski (VHS dönemi gibi) referanslar yerine güncel konular/öğeler tercih edilir.
- **What If** kanalı: "what if" senaryoları (örn. zombi kıyameti). **Tüm görseller piksel art** (bkz. Piksel art nişi).

## Girdiler
- MP3 + SRT (ElevenLabs). SRT satır bazlıdır; kelime zamanları sesteki gerçek duraklamalara göre yeniden hizalanır (aşağıda).
- SRT yoksa MP3 + senaryo metni yeter: pocketsphinx ile zorlamalı hizalama (bkz. SRT'siz hizalama). Metin varsa SRT olsa bile pocketsphinx hizalaması daha kesin sonuç verir.
- Niş (tema paketini belirler).
- İsteğe bağlı görsel klasörü (`03_kodak_fabrika.jpg` gibi sahne sırasıyla adlandırılmış).
- Başlıklı senaryo metni (.txt veya sohbete yapıştırılmış): chapter kartları buradan alınır (bkz. Chapter başlıkları).
- Senaryoda `<break time=...>` etiketi varsa SRT'ye metin olarak sızar: altyazıda temizle. Murat'a ElevenLabs'ta break etiketi yerine paragraf boşluğu kullanmasını hatırlat.

## Çalışma akışı
1. Sesi ölç, tahmini süreyi söyle. Ölçülen hızlar (2 çekirdek): basit sahnelerde ~0,13–0,2 sn/kare, ~50 sahnelik uzun videoda ~0,25 sn/kare. İki paralel render kulvarı ile 10 dk video ≈ 45–50 dk render; sahne kurulumu 10–12 dk'lık videoda ~1 saat. Piksel art 50 sn'lik deneme iki kulvarla ~3–5 dk.
2. Senaryoda bariz sorunlar varsa (gerçek dışı fiyat, yanlış tarih, iftira riski) kısaca belirt ama sesi değiştirme; ekranda ses ne diyorsa onu göster.
3. Uzun videoda önce ilk ~1,5 dakikayı (intro + ilk chapter kartı) önizleme olarak render edip gönder (720p, crf 26, küçük dosya); kalan parçaların render'ını hemen arka planda başlat (Murat değişiklik isterse durdur). Tam render'ı parça parça yap (bkz. Parçalı render).
4. Kelime hizalama → sahne planı (anahtar kelimelerin gerçek zamanlarına bağla) → önizleme kareleri (contact sheet ile gözle kontrol, çakışma/taşma düzelt) → tam render → ses miksi → mux → teslim sıkıştırması → teslim.
5. Teslim: SendUserFile + masaüstünde `Faceless YouTube - <Konu>` klasörü (bkz. Teslim). Revizyonlar `_v2`, `_v3` son ekiyle aynı klasöre.
6. Murat "durdur" derse: süreçleri PID ile durdur (`pkill -f` kendi kabuğunu da öldürebilir), bitmiş parçaları sakla, proje klasörüne `RESUME.md` yaz (bitenler, kalanlar, komutlar). Konteyner uzun süre boşta kalırsa geri alınabilir; bunu Murat'a söyle.

## Nişler ve paletler
| Niş | Zemin | Metin | Vurgu | Diğer | Görsel dil |
|---|---|---|---|---|---|
| Makine & mühendislik tarihi (machineink) | #1B2021 | #E3DCC2 | #E3DC95 | #A6A867 ikincil, #51513D ızgara/çizgi | Blueprint/teknik çizim, çizilerek beliren makineler, çalışan dişli/piston mekanizmaları, patlatılmış montaj, patent kartı, mucit zaman çizelgesi. Başlık serif, etiket monospace. |
| Şirket çöküşü + dolandırıcılık/skandal (Scamrupt) | #000000 | #AFAAB9 | #60BB9F para/büyüme | #764252 ikincil, kırmızı #C20027 çöküş/suç | Finans terminali + soruşturma dosyası: üst HUD ("CASE FILE / ŞİRKET", chapter adı, yıl kutusu), panel kartlar, damgalar (FILED, SHELVED), sayaçlar, bar/donut grafikler, mahkeme belgesi kartı, kişi dosyası ("NO PHOTO ON FILE"). Fontlar: IBM Plex Serif (başlık), JetBrains Mono (etiket), Inter (rakam/altyazı) — @fontsource npm. |
| Küçük işletme ekonomisi | #DEE5E5 (açık) | #082D0F | #00BF43 para | #4F8A88 ikincil/asfalt, #9DC5BB yüzey, kartlar #F4F8F7 | Temiz infografik + izometrik çizim: gelir–gider şelalesi, birim ekonomi, izometrik işletme (otopark vb.), sayaçlar. Font Poppins + Inter. Köşede "Örnek hesaplama · rakamlar konuma göre değişir" notu. |
| "Vücudunda ne olur?" | #FBFAF8 (açık) | koyu | #0036D8 vücut/bilgi | #55A400 iyi, #B50F00 kötü, #E7DECD yüzey | Klinik sade: stilize vücut silueti, organın parlaması, saat/gün zaman çizelgesi, seviye grafikleri. Ekrana küçük kaynak notları koy (YouTube sağlık politikası). |
| **What If (piksel art)** | onaylanmış varsayılan palet (aşağıda) | krem #f2e9d8 | sarı #ffcf5a (aktif kelime, lamba), kırmızı #d23d3d (tehlike) | gece morları/lacivert, ekran mavisi, zombi yeşili | Retro oyun sahneleri, kodla çizilmiş karakterler, telefon/sohbet arayüzü, oyun HUD'u, detaylı yüz yakın çekimleri. Ayrıntılar aşağıda. |

Açık zeminli nişlerde altyazı koyu kutu içinde (örn. rgba(8,45,15,.93) + açık metin + vurgu rengi aktif kelime). Koyu zeminde gölgeli açık metin + vurgu rengi aktif kelime.

Tarih/belgesel tarzı (Zanzibar testi) için kullanılan palet: zemin #0a0c0f, kağıt #e9dcc0, altın #d4a84b, kırmızı #c23b2a; Lora serif + Inter, film greni, vinyet.

## Piksel art nişi (What If kanalı) — Murat'ın onayladığı stil (zombi "Hour Zero" denemesi, v3)

### Motor
- Sahne 480×270 tamponda çizilir (birim = 4 çıktı pikseli). Çıktı canvas'ı 1920×1080; her karede tampon `drawImage(buf, ox, oy, 480/z, 270/z, 0, 0, 1920, 1080)` ile kameraya göre kırpılıp büyütülür (`imageSmoothingEnabled=false`, CSS `image-rendering:pixelated`). Anti-aliasing, bulanıklık, serbest döndürme yok.
- Çizim yardımcıları: `R(x,y,w,h,renk)` (yuvarlanmış fillRect), `px`, `line` (Bresenham), `circ`, `dith(x,y,w,h,renk,seviye)` (Bayer 4×4), `vgrad` (renk bantları + dithering geçiş), tohumlu `rng`. Tüm renkler palet sözlüğünden.
- Metinler (etiket, sohbet, UI) DOM'da `#ui` katmanında, düşük çözünürlük koordinatlarıyla (×4) konumlanır; `#ui`'ya kamerayla aynı dönüşüm uygulanır: `transform-origin:0 0; transform: scale(z) translate(-ox*4px, -oy*4px)`. Altyazı kutusu `#ui` dışında kalır (zoom'dan etkilenmez).
- Sahneler `scene('ifade', draw(t, lt, s), {cut})`; her sahnenin DOM öğeleri `s.ui` dizisinde, aktif olmayan sahnelerinki gizlenir. Geçiş varsayılan 0,3 sn **Bayer dissolve** (iki tampon piksel eşikle karışır); şok anlarında `{cut:true}` sert kesme.
- Ekran sarsıntısı tam piksel adımlarla (`shake(t, genlik, süre)`).

### Palet (onaylı varsayılan; konu değişince benzer mantıkla uyarlanabilir)
`k #0b0b14, n #151528, d #22213d, m #34305a, v #4f4580, l #7a6aa8, w #f2e9d8, g1 #c9c1b1, g2 #8a8579, g3 #4a4744, y #ffcf5a, o #f08a24, r #d23d3d, R #7a1f2b, z #7cc36a, Z #3e7a4a, b #5fb4e6, B #2a6fa8, s #e0b48a (ten), S #a8754f (ten gölge), h #2b1d1a (saç/ahşap), c #3d5a8a (kapüşon), C #26385a (kapüşon gölge/pantolon)`

### Ana karakter (onaylı)
- Kahverengi saçlı, açık tenli, **mavi kapüşonlu (beyaz ipli)** genç erkek; koyu pantolon. Bu görünüm kanalın sabit karakteri olarak kullanılır (seri boyunca aynı).
- Uzak plan: dikdörtgenlerle ~22×40 px, nefes animasyonu (1 px), elinde ekranı parlayan telefon; karanlıkta yüzü telefonun mavi ışığıyla hafif aydınlanır.
- Bilinen oyun/film karakterleri, logo, marka yok; yan karakterler jenerik ve palet varyantlı.

### Yüz yakın çekimleri (Murat'ın isteği: "her zaman değil", jestler belli olacak şekilde detaylı)
- Küçük kafaya zoom yapma; ayrı çizilmiş büyük portre kullan: kafa ~68×84 düşük çözünürlük px (ekranın ortası, altyazı kutusunun üstünde), saç (üstte düzensiz tutamlar + gri parlama), kulaklar, burun gölgesi, bir yanak düz gölge bandı (yüze nokta deseni koyma — sakal gibi görünüyor), boyun, kapüşon + ipler.
- Gözler: beyaz 16×(10×açıklık), mavi iris, siyah göz bebeği, 1 px parlama, üst kirpik çizgisi; ~3,7 sn'de bir göz kırpma.
- İfade ön ayarları (`EXPR`): `bored` (gözler yarı kapalı, aşağı bakış, düz ağız), `annoyed` (göz devirme, yana kıvrık ağız), `horror` (kocaman göz, minik göz bebeği, kalkmış kaşlar, açık çığlık ağzı, ter damlası, titreme), `fear` (kalkık kaşlar, titreyen ağız, ter, kırmızı alarm zemini), `calm` (kapalı gözler, küçük "o" ağız, nefes buharı), `determined` (çatık kaşlar, kısık göz, sırıtma). Parametreler: göz açıklığı, bakış dx/dy, göz bebeği boyu, kaş eğimi/yüksekliği, ağız şekli, ter, nefes, titreme, ışık (telefon mavisi sol kenar ışığı / kırmızı). Yeni duygu gerekirse aynı parametrelerle yeni ön ayar ekle.
- Kullanım: duygusal vurgu anlarında 1–2 sn'lik sert kesme olarak araya girer (`closeup(t0,t1,ifade)`), yaklaşık her 8–10 sn'de en fazla bir tane; süre boyunca %6 yavaş yakınlaşma. Arka plan koyu, kenarlarda kademeli (bantlanmayan) dithering vinyet.

### Kamera zoom'ları (Murat'ın isteği)
- Ana karaktere ve vurgulanması gereken yerlere/karakterlere ara ara yakınlaş: `cam(t0, t1, x, y, z, giriş, çıkış)` — t0'da `eio` ile hedefe gider, t1'e kadar kalır, sonra 1×'e döner. Tipik z 1,5–3,0; giriş 0,3–0,7 sn.
- Örnek vurgular: donan TV, ışıkları sönen pencere, tek kalan sinyal çubuğu, video içindeki ısırma anı, gelen bildirim, konum etiketi.
- Özne kadrajda altyazı kutusunun üstünde kalmalı (merkez y'yi buna göre seç; gerekirse öznenin biraz altını merkezle). Kamera kesitinin bitişi sahne değişiminden önce olmalı (yoksa sonraki sahne zoom'lu açılır). Görünüm `clamp` ile tuval sınırları içinde tutulur.

### Hazır sahne bileşenleri
- **Oda seti:** mor duvar + dikey çizgi dokusu, ahşap zemin, şehir silueti görünen pencere (tohumlu binalar, yanan pencereler `lit` oranıyla söndürülebilir), duvar saati, takvim ("TUE"), TV + dolap, koltuk, ayaklı lamba + ışık konisi dithering. Durumlar: TV `on` (hareketli çizgi film) / `freeze` (donmuş kare + glitch çizgileri) / `off`; lamba titreme dizisi (14 Hz aç/kapa); karanlık = siyah Bayer dithering **~0,72** (0,8+ çok boğuk), telefon ışığı karanlıktan sonra yeniden çizilir.
- **Büyük telefon:** ekran ortada (~140×212), durum çubuğu (saat, pil, 4 sinyal çubuğu; zayıf sinyalde tek çubuk kırmızı yanıp söner), "GROUP CHAT" başlığı + okunmamış rozeti (kırmızı, 99+'a kadar sayar). Mesajlar alttan yukarı yığılır, isimler renkli (SAM mavi, JULES turuncu, ALEX yeşil, MAYA kırmızı gibi), metin Pixelify ~26px; "patlıyor" anında 0,28 sn arayla mesaj yağmuru + titreşim + sarsıntı. Bildirim banner'ı üstten kayarak iner (avatar, isim, mesaj); kritik cümle büyük karta (siyah, kırmızı çizgili, Press Start 2P) kelimeyle senkron yazılır ve arkadaki sohbet metinleri gizlenir.
- **Video içinde video:** titreyen el kamerası (±2 px), REC noktası, dosya adı etiketi ("VID_0231.MP4 · DOWNTOWN", "VIDEO 2 / 3"), ilerleme çubuğu, tarama çizgileri, klipler arası 0,2 sn statik gürültü, konum etiketi ("⌖ ANOTHER CITY"). İnsanlar ~8×18 px (2× boy), birbirine ve ana olaya binmeyecek aralıklarla.
- **Oyun arayüzü metaforları:** başlık ekranı (Press Start 2P büyük başlık + koyu kırmızı gölge, alt başlık sarı, yanıp sönen "00:00", yıldızlar + siluet), yükleme çubuğu ("RESTORING POWER...") → kırmızı "FAILED", nefes halkası ("BREATHE"), güçlendirme kartı ("BUFF UNLOCKED / HEAD START / +1 ADVANTAGE", sarı çerçeve, piksel yıldız), karşı apartman pencerelerinde telefon ışığındaki siluetler + konuşma balonları.
- **Chapter kartları:** oyun başlık/"LEVEL" ekranı mantığında (numara yok, sadece başlık), kısa 8-bit jingle.

### Yazılar
- Fontlar npm @fontsource (OFL): `pixelify-sans` (altyazı, sohbet, uzun metin), `press-start-2p` (başlık, UI etiketleri), `silkscreen` (alternatif).
- Altyazı: alt kenarda oyun diyalog kutusu (koyu #0b0b14 zemin, 8 px krem çerçeve + 8 px koyu dış çerçeve), Pixelify 48px, geçmiş kelimeler krem, aktif kelime sarı #ffcf5a, gelecek kelimeler soluk.

### Ses (chiptune)
- SFX numpy ile kare/üçgen dalga + gürültü: `ping` (mesaj), `notif` (bildirim üçlüsü), `vibrate`, `buzz` (lamba titremesi), `glitch`, `powerdown` (düşen kare dalga), `tick` (saat), `fail`, `cityoff`, `static`, `sting`, `pin`, `hit` (kritik cümle), `heart`, `powerup` (arpej), `boom8` (başlık), `blip`.
- Müzik: sakin bölümde A minör kare dalga arpej + üçgen bas (~100 bpm); şok cümlesinde ("It doesn't.") müzik kesilir; gerilimde nabız gibi bas + hi-hat, kritik mesajda yoğunlaşır; "avantaj" anında kısa majör arpej, sonra sakin bas.

### Thumbnail ve reels
- Thumbnail: bu kanalda gerçek fotoğraf yerine piksel art (marka bu). Büyük, tanınabilir tek sahne + en fazla 2 kısa metin, piksel font, yüksek kontrast; ana karakterin yüz yakın çekimi (dehset/korku ifadesi) güçlü aday. Belgesel nişlerindeki "line-art değil gerçek fotoğraf" kuralı bu kanal için geçerli değil.
- Reels: aynı düzen; kanca ve altyazı piksel fontla, panel kenarı piksel çerçeve.

### Kontrol
- Önce 3–4 örnek kare (stil, karakter, altyazı kutusu, yüz yakın çekimi) göster, sonra tam render.
- Contact sheet'te: bulanık kenar, metin taşması, altyazı kutusunun örttüğü özne, üst üste binen figürler, yanlış anda kalan zoom.

## Telif ve içerik kuralları (Murat ile anlaşıldı)
- Görselleri Claude kendisi çizer (SVG/canvas): makineler, binalar, araçlar, haritalar, stilize portre siluetleri, piksel karakterler. Gerçekçi gerçek-kişi portresi yok.
- İkonlar: açık kaynak, ticari kullanıma uygun kütüphaneler npm'den — `@phosphor-icons/core` (MIT; assets/<weight>/<ad>-<weight>.svg, viewBox 0 0 256 256), Lucide, Tabler.
- Harita: `world-atlas` + `topojson-client` + `d3-geo` (npm) ile SVG path'e çevir.
- Gerçek fotoğraf gerekiyorsa yalnızca kamu malı/serbest lisanslı arşivler (Wikimedia Commons — lisansı dosyada kontrol et, Library of Congress, NASA/ABD devlet arşivleri, ABD'de 1929 öncesi yayımlar) veya Murat'ın verdiği/ürettiği görseller. İndirme yolu için bkz. Fotoğraf temini.
- Şirket logoları asla çizilmez/yeniden üretilmez; şirket adı sade tipografiyle yazılır. Fotoğraftaki gerçek tabela/mağaza görünebilir; fotoğraftaki ürün üzerindeki marka logoları (örn. kasetteki TDK) klonlama ile temizlenir.
- Şiddet piksel art'ta stilize ve ölçülü (ısırma anında küçük kırmızı dithering; açık vahşet yok).
- Dolandırıcılık videolarında mahkeme kararı/resmi kayıt dili; kesinleşmemişte "iddia edilen".
- Tamamen insansız seri üretim yapma; YouTube "inauthentic content" riski. Murat'ın editoryal onayı akışın parçası.

## Teknik pipeline
Klasör: `/home/claude/<proje>/` — `voice.mp3`, `voice.srt` (varsa), `script.txt`, `index.html`, `engine.js`/`pixel.js`, `draw.js`, `scenes.js`, `words.js`, `icons.js`, `render_range.py`, `preview.py`, `sfx.py`, `out/`, `prev/`.

Araçlar (kontrol et): ffmpeg, node/npm, python3 + numpy/scipy/PIL, Python playwright (Chromium /opt/pw-browsers, `playwright install` çalıştırma). Fontlar: Inter (sistem), `/usr/share/fonts/truetype/google-fonts/` altında Lora ve Poppins; diğerleri @fontsource npm paketlerinden `@font-face` ile göreli/file:// URL.

### Motor mimarisi
- Tek HTML sayfa 1920×1080; tüm animasyon `window.render(t)` ile deterministik (CSS animasyonu yok). Her kare: `render(t)` → Playwright JPEG screenshot → ffmpeg'e pipe.
- Yardımcılar: `clamp, lerp, pr(t,a,b), eo, eio, eback`, tohumlu `rng(seed)` (mulberry32).
- Zamanlar SRT tahmininden değil, hizalanmış kelime zamanlarından seçilir (`at('ifade')`, `atE('ifade')`).
- Kelime kelime altyazı: kelimeleri ≤7 kelimelik ifadelere böl (noktalama veya >0,35 sn boşlukta kır); aktif kelime vurgu rengi, geçmiş beyaz/krem, gelecek soluk. Seslendirmede okunan başlık kelimeleri altyazıdan çıkar. Ekranda aynı cümle büyük senkron metin olarak gösteriliyorsa o aralıkta altyazıyı gizle (`nocaps`).
- Efekt örnekleri: patlama/duman/ekran sarsıntısı, flaş, film greni (6 önceden üretilmiş noise karesi), daktilo, damga, sayaçlar, kamera zoom'lu SVG harita, izometrik çizim, şelale grafiği, nokta ızgarası.
- CSS/JS tuzakları: stil dizelerini birleştirirken her parçayı `;` ile bitir (yoksa sonraki `transform` sessizce düşer); konumlanan metin öğelerine `width:max-content` ver; animasyon transform'u öğenin temel transform'unu (`translateX(-50%)`) ezmesin — temel transform'u sakla ve başa ekle; başka dosyadaki `const` global'ler `window` üzerinde değildir — `typeof X!=='undefined'` ile kontrol et.
- **Önizleme tuzağı:** preview betiklerini `| head` ile borulama — SIGPIPE betik ilk satırdan sonra ölür, yeni kareler yazılmaz ve eski kareler yeni sanlır. Çıktıyı `>/dev/null 2>&1` ile at veya tamamını oku; şüphede dosya saatlerini kontrol et.

### Kelime hizalama (SRT varsa)
```python
# align_words.py <srt> <mp3>  -> words.js (window.WORDS=[{w,s,e}])
import re,json,sys,subprocess
srt,mp3=sys.argv[1],sys.argv[2]
def ts(s):
    h,m,r=s.split(':');sec,ms=r.split(',');return int(h)*3600+int(m)*60+int(sec)+int(ms)/1000
W=[]
for b in re.split(r'\n\s*\n',open(srt).read().strip()):
    L=b.strip().split('\n');a,z=[ts(x.strip()) for x in L[1].split('-->')]
    text=' '.join(L[2:]);m=re.search(r'<break\s+time="([\d.]+)s"\s*/>',text)
    if m: z-=float(m.group(1))
    ws=re.sub(r'<[^>]*>','',text).replace('"','').split();wt=[len(w)+2 for w in ws];c=a
    for w,k in zip(ws,wt): d=(z-a)*k/sum(wt);W.append({'w':w,'s':c,'e':c+d});c+=d
out=subprocess.run(['ffmpeg','-i',mp3,'-af','silencedetect=noise=-38dB:d=0.22','-f','null','-'],capture_output=True,text=True).stderr
st=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',out)];en=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',out)]
DUR=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',mp3],capture_output=True,text=True).stdout)
sil=[s for s in zip(st,en) if s[0]>0.1 and s[1]<DUR-0.3]
AUD_END=st[-1] if st and st[-1]>DUR-1.5 else DUR
cand=[i for i,w in enumerate(W[:-1]) if re.search(r'[.,;:!?]$',w['w'])]
S,C=len(sil),len(cand);INF=1e9
dp=[[INF]*(C+1) for _ in range(S+1)];bk=[[None]*(C+1) for _ in range(S+1)]
for j in range(C+1): dp[0][j]=0
for i in range(1,S+1):
    dp[i][0]=dp[i-1][0]+2;bk[i][0]=('s',0)
    for j in range(1,C+1):
        best=(dp[i][j-1],('c',j-1))
        if dp[i-1][j]+2<best[0]: best=(dp[i-1][j]+2,('s',j))
        c=abs(W[cand[j-1]]['e']-sil[i-1][0])
        if c<3 and dp[i-1][j-1]+c<best[0]: best=(dp[i-1][j-1]+c,('m',j-1))
        dp[i][j],bk[i][j]=best
i=S;j=min(range(C+1),key=lambda j:dp[S][j]);M=[]
while i>0:
    k,pj=bk[i][j]
    if k=='m': M.append((cand[pj],sil[i-1]));i-=1;j=pj
    elif k=='s': i-=1;j=pj
    else: j=pj
M.reverse();anch=[(-1,(0,0))]+M+[(len(W)-1,(AUD_END,AUD_END))];new=[]
for (a,(s0,e0)),(b,(s1,e1)) in zip(anch,anch[1:]):
    ws=W[a+1:b+1];wt=[len(w['w'])+2 for w in ws];c=e0
    for w,k in zip(ws,wt): d=(s1-e0)*k/sum(wt);new.append({'w':w['w'],'s':round(c,3),'e':round(c+d-.02,3)});c+=d
open('words.js','w').write('window.WORDS='+json.dumps(new)+';')
print(len(sil),'sessizlik,',len(M),'eşleşme')
```
Not: Sesin başındaki sessizlik bir `<break>` olabilir; ilk cümlenin okunup okunmadığını silencedetect çıktısıyla doğrula, varsayma.

### SRT'siz hizalama (MP3 + senaryo metni)
- Model sunucuları (Whisper/HF) proxy'den geçmiyor; `pip install --break-system-packages pocketsphinx` çalışıyor ve İngilizce modeli paketin içinde geliyor.
- Metni normalize et (küçük harf, ’→', noktalama at, tireli kelimeleri parçala; her parçaya orijinal kelime kimliği `o` ver ki altyazıda tekrar birleşsin). Sözlükte olmayan kelimeleri (`cmudict-en-us.dict`) listele ve `Decoder.add_word(kelime, 'F O N E M L E R')` ile elle ekle (özel adlar, marka/ürün adları).
- Sesi 16 kHz mono s16le'ye çevir; `d=Decoder(samprate=16000,bestpath=False)`, `d.set_align_text(metin)`, `start_utt / process_raw(raw, full_utt=True) / end_utt`; `d.seg()` içinden `<s>`, `</s>`, `<sil>`, `(NULL)`, `[NOISE]` dışındaki segmentler kelimelerle bire bir eşleşir; zamanlar `seg.start_frame/100`, `(seg.end_frame+1)/100`. 10 dk ses ~20 sn sürer.
- Senaryodaki başlıkların okunup okunmadığını önce ilgili aralıkta serbest tanıma (set_align_text olmadan) ile kontrol et; okunduysa hizalamaya dahil et ve chapter zamanı olarak kullan.
- Doğrulama: satır başlarını silencedetect boşluklarıyla karşılaştır; 1,2 sn'den uzun kelime varsa incele.

### Render
```python
# render_range.py <out.mp4> <başlangıç_sn> <bitiş_sn>
import asyncio,subprocess,sys,time
from playwright.async_api import async_playwright
FPS=30;out=sys.argv[1];a=float(sys.argv[2]);b=float(sys.argv[3]);i0=round(a*FPS);i1=round(b*FPS)
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(args=['--allow-file-access-from-files'])
        pg=await br.new_page(viewport={'width':1920,'height':1080})
        await pg.goto('file:///home/claude/PROJE/index.html');await pg.wait_for_function('window.READY');await pg.evaluate('document.fonts.ready')
        t0=time.time()
        for i in range(i0,i1):
            await pg.evaluate(f'render({i/FPS})');ff.stdin.write(await pg.screenshot(type='jpeg',quality=93))
            if (i-i0)%300==0: print(out,i-i0,i1-i0,round(time.time()-t0),flush=True)
        await br.close()
asyncio.run(main());ff.stdin.close();ff.wait();print('done',out)
```
Uzun render'ı arka planda çalıştır (run_in_background) ve Monitor ile bitiş/hata satırını izle. `preview.py` aynı kurulum, sadece verilen saniyelerde `prev/<t>.jpg` kaydeder, pageerror'ları ve `window.DIAG`'ı yazdırır.

### Ses tasarımı ve miks (numpy/scipy ile sentez)
- Efekt olayları sahne kodunda `sfx(tip, zaman, kazanç)` ile kaydedilir, sayfadan `window.SFX` olarak dışa aktarılıp sentezlenir.
- Belgesel yapı taşları: `boom`, `thump`, `whoosh` (sahne geçişinden ~0,35 sn önce, aralarında en az 3,5 sn), `click`, `key` (daktilo), `pop` (düşük seviye), `tick` (sayaç), `ching` (para sonucu), `scratch` (üstünü çizme), `riser` + `shimmer` (chapter kartı), `glitch`, kısa reverb. Piksel art için chiptune seti yukarıda.
- Müzik yatağı: belgesel nişlerinde karanlık drone (detune saw, lowpass, minör akorlar) + yavaş nabız; ekonomi nişinde majör pad + bas + pluck arpej; What If'te chiptune. Müzik ve efektler kodla sentezlendiği için sınırlı; Murat lisanslı müzik/efekt verirse onunla miksle.
- **Seviyeler (Murat: efektler anlatımı asla bastırmamalı):** müzik anlatımın ~17–18 dB altında (RMS ile ölç; dinleyemezsin). Ducking: `duck = 1 − 0,5·(ses zarfı)` (0,12 sn zarf, 0,25 sn yumuşatma). Miks: `mix = V + M·duck·10^(−2/20) + FX·(0,3 + 0,7·duck)·0,32` — efektler konuşma sırasında ~−10 dB daha kısık, duraklarda biraz açılır. Tekil efekt kazançlarını 0,3–0,6 aralığında tut, sadece birkaç vurgu (hit, boom) 0,8–1.
- **Performans:** uzun sinyallerde (`np.convolve` ile kutu filtresi) asla doğrudan konvolüsyon kullanma — 10 dk seste saatlerce sürer. `scipy.ndimage.uniform_filter1d` veya `fftconvolve` kullan; tüm miks ~30 sn sürmeli.
- Son: `ffmpeg -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 -c:a aac -b:a 256k mix.m4a`.

## Chapter başlıkları (uzun video)
- Başlıkları senaryo metninden al; zaman = o bölümün ilk cümlesinin hizalanmış başlangıcı (başlık okunduysa okunduğu an).
- "Chapter 1" gibi numara yok, sadece başlık. Kart: tam ekran koyu overlay (~.95), ortada büyük başlık + altında çizilen vurgu çizgisi; t-0,3'te açılır, ~3 sn kalır, anlatım altında devam eder. Kart sesi: kısa riser + yumuşak boom + shimmer (spam yok). Piksel art'ta oyun başlık ekranı stili.
- Kart kapanınca bölüm adı HUD'a/etikete yazılır.
- Başlık seslendirmede okunmuşsa kartı tam okunduğu ana koy, o kelimeleri altyazıdan çıkar, Murat'a söyle.
- Sonunda YouTube açıklaması için chapter listesi ver (0:00 ile başlar, gerçek ses zamanları).

## Uzun video motoru (belgesel nişleri, sahne listesi)
- `engine.js` (yardımcılar + bileşenler + HUD + altyazı + chapter + fx), `draw.js` (çizimler), `scenes.js` (sahne listesi) ayrı tutulur. Sahneler senaryo ifadeleriyle zamanlanır: `scene('ifade', {year}, builder)`; içeride olaylar `S.w('ifade')` ile bulunur. Bulunamayanlar `MISSING` listesine düşer → render öncesi `window.DIAG` ile kontrol et.
- Builder içinde animasyonlar deklaratif kaydedilir (`S.up / pop / slide / stamp / type / count / draw / grow / strike / dimTo / sync`), her kare genel döngüde uygulanır; özel hareket için `S.u(fn)`. Sahne kökü süre boyunca hafif içe zoom (~%2).
- Hazır bileşenler: panel kart (köşe işaretli), chip, satır + check/cross, bar, damga, sayaç, senkron büyük metin, donut (stroke-dasharray; SVG'yi CSS `rotate` ile çevir, `transform` niteliği kullanma), zaman çizelgesi, ikon ızgarası, line-art araç/makine çizimleri.
- Kontrol: her sahneden kare al (sahne süresinin ~%75'i), 3×2 contact sheet ile bak; uzun boş sahne, çakışan/taşan öğe, kırpılan metin ara.
- Görsel yoğunluk: uzun videoda en geç 4–6 sn'de bir yeni sahne veya sert kesme koy; chapter kartı dışında tek bir görsel 6 sn'den uzun kalmasın (contact sheet'te bunu uzun boş sahne say). Çalışma akışındaki "~50 sahne" tipik 10 dk videonun render hızı ölçümüdür, sahne tavanı veya hedefi değildir. Belgesel kanallarda (machineink, Scamrupt ve What If dışındaki her kanal) dakikada en az 2 Wikimedia fotoğrafı kullan (kamu malı veya CC; lisansı dosyada kontrol et). Uygun fotoğraf yoksa o vuruşu kodla çiz ve devam et. What If bu minimumdan muaftır: aynı 4–6 sn temposu, tüm görseller piksel art (bkz. Piksel art nişi); bu kanalda fotoğraf arama ve indirme yok.

## Parçalı render
Parçaları (örn. 0–95, 95–250, 250–400, 400–530, 530–son) iki paralel kulvarda arka planda render et (her kulvar ayrı Chromium). Sonra `ffmpeg -f concat -safe 0 -i list.txt -i mix.m4a -map 0:v -map 1:a -c copy -shortest -movflags +faststart master.mp4`.

**Teslim sıkıştırması:** film greni crf 18'de dosyayı devasa yapar (10 dk ≈ 2 GB). Teslim için `-c:v libx264 -preset faster -crf 25 -tune film -vf hqdn3d=6:4:8:6` (10 dk ≈ 70 MB, ~10 dk encode); önce 20 sn'lik örnekle boyut ve netliği kontrol et. Piksel art'ta gren yok ve denoise piksel kenarlarını bozar: concat + `-crf 20` yeterli (50 sn ≈ 25 MB).

## Dikey reels (9:16, "ölü alan yok")
- Video başına **4 reel** yeterli (Murat paylaşmayı unutuyor). Seçim: kendi içinde mini hikâye, ilk saniyede kanca, uzun videoyu bilmeden anlaşılır, 30–50 sn. Öncelik: anekdot, ters köşe, cliffhanger. Aralıkları kelime zamanlarından hesapla (cümle başı −0,15 sn, son kelime +0,7 sn); bir chapter kartının başlangıcına taşma.
- Düzen 1080×1920: üstte cetvel + "KANAL · NİŞ · KONU" etiketi (y≈180–230); kanca başlığı (serif ~76px, anahtar kelime vurgu renginde, İngilizce) y≈250; ortada uzun videonun sahnesi panel olarak — 1920×1080 sahne **kırpmadan** `scale(.5625)` → 1080×608, y≈580, köşe işaretli çerçeve; altında büyük altyazı (Inter 800 ~68px) y≈1260; ilerleme çubuğu y≈1590; son 3 sn "FULL STORY ON THE CHANNEL"; en altta soluk kanal filigranı.
- Uygulama: `reel.html` aynı betikleri yükler (`#stage` panelin içinde, `#caps` panelin dışında); `renderReel(rt)` = `render(a+rt)` + kanca/ilerleme/fade. Ses: tam miksten `-ss a -t L` kes, fade in/out, loudnorm -14. Teslim encode'u crf 21 + aynı hqdn3d (piksel art'ta hqdn3d yok).
- Hız: ~0,3 sn/kare; iki kulvarla 5 reel ≈ 35–40 dk.

## Thumbnail
- 1280×720, YouTube "Test & compare" için 3–4 varyant; her biri bir başlıkla eşlenir.
- **Konu anında tanınmalı** (Murat'ın kuralı): ikonik obje/tabela/araç büyük ve **tam renkli**. Belgesel duotone/bordo filtre ikonik renkleri öldürür (Blockbuster'ın mavi-sarı tabelası kayboldu, video tutmadı) — tanınırlık rengi taşıyorsa rengi koru, sadece kontrast/doygunluk artır.
- Metin en fazla 2 öğe, toplam ≤4–5 kelime, kalın, yüksek kontrast; mobilde okunur boyut. Taşma için render sonrası mutlaka bak.
- Hedef kitle 18–35: VHS gibi çok eski semboller yerine izleyicinin tanıdığı öğe (Netflix gibi) öne çıksın.
- Gerçek fotoğraf + kesme: rembg (`pip install "rembg[cpu]"`, model `isnet-general-use` GitHub'dan iner) → maske deliklerini `ndimage.binary_fill_holes` ile doldur → istenmeyen parçaları (lamba vb.) maskeden sil → ürün üstündeki marka logolarını yakın dokudan klonla (cv2.inpaint kenarda lekeli sonuç verdi) → renk/kontrast/unsharp → yumuşak alfa + drop-shadow. Eskitme (gri + gren + çizik) sadece renk tanınırlık için önemli değilse.
- Fotoğrafa eklenecek hasar/efekt (dökülmüş VHS bandı gibi) canvas'ta çizilebilir: düz çizgi/ip gibi değil, yassı ve bükülen şerit (genişlik |cos(faz)| ile değişir, ön yüz koyu, arka yüz parlak), birkaç dolaşık şerit. İnce çizgiyle çizilmiş çatlaklar sahte duruyor — kullanma.
- Kendi line-art çizimini belgesel nişlerinde fotoğraf yerine kullanma (Murat: "berbat"). What If kanalında piksel art kullanılır.
- Fotoğraf lisansını Murat'a söyle ve açıklamaya eklenecek atıf satırını hazır ver (CC BY/BY-SA → fotoğrafçı + lisans; CC0/kamu malı → gerekmez). Görseldeki obje videodaki iddiayla uyuşmuyorsa (örn. 1930'lar Brownie ≠ ilk dijital kamera) metinde iddia etme.

## Fotoğraf temini
- Konteyner ve bağlı bilgisayarın kabuğu dış sitelerden görsel indiremiyor (proxy). Çalışan yol: bağlı bilgisayardaki **yerleşik tarayıcı** (Claude_Browser araçları; önce built-in-browser skill'ini oku). commons.wikimedia.org ve thumb.wikimedia.org için `request_access` (scope "site").
- Aday bulma: commons sayfasında `javascript_tool` ile API çağrısı — `/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=...&prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=LicenseShortName|Artist&iiurlwidth=1920`. Görmek için `Special:FilePath/<dosya>?width=1000`'e git ve küçük ekran görüntüsü al.
- İndirmeden önce Murat'tan onay al (dosya adı, kaynak, lisans, boyut). İndirme: commons sayfasındayken `fetch(thumburl)` → blob → `<a download>` tıklat (görsel belge sekmesinde çalışmadı) → `~/Downloads` erişimi iste → `device_stage_files` ile al. Murat'a İndirilenler'deki dosyayı silebileceğini söyle.

## Yayın metinleri
- Başlık: 5 öneri, ~60 karakterden kısa, konunun tanınır adı başta (aranan kelimeler: örn. "Blockbuster", "Netflix"), her birini uygun thumbnail ile eşle; tercihini söyle. Belirsiz başlık ("The $50 Million Mistake…") yerine hikâyeyi tek cümlede veren başlık.
- YouTube açıklaması: 2–3 cümlelik kanca paragrafı → chapter listesi → yorum sorusu → kaynak satırı (senaryodaki kaynaklar; paraphrase notu; "All graphics are original illustrations") → fotoğraf atıfları → 6–8 hashtag. Ayrıca etiket listesi.
- Reels açıklamaları (İngilizce): kanca cümlesi → 1–2 cümle bağlam → yorum sorusu → "Full story → link in bio" → 5–6 hashtag. Paylaşım sırası öner (en güçlü kanca/cliffhanger en sona).
- Murat'ın tercihi: istemedikçe metinleri dosya yerine sohbete yaz.

## Bilinen sınırlar
- Bağlı bilgisayar uzun render sırasında kopabilir; o zaman SendUserFile ile teslim et, bağlantı gelince masaüstüne yaz.
- Müzik/efektler sentez; Murat lisanslı müzik verirse onunla miksle.
- Oturum kullanım limiti gelebilir; uzun işlerde ara durumu `RESUME.md`'ye yaz.

## Teslim
- Videoyu SendUserFile ile sohbete gönder (display: render).
- Masaüstüne kaydet: `~/Desktop` için klasör erişimi iste (device_request_folder_access), dosyayı `device_commit_files` ile `/Users/tekin/Desktop/Faceless YouTube - <Konu>/<dosya>` yoluna yaz (fileUuid ile; stagedPath HTTP 400 verdi). Reels → `Reels/`, thumbnail'ler → `Thumbnails/` alt klasörü.
- Tek dosya sınırı 30 MB, çağrı başına 100 MB. Büyük dosyada: `split -b 28m -d` → parçaları SendUserFile (display: attach, "indirmene gerek yok" notuyla) → commit `.parts/` altına → device_bash ile `cat` birleştir → md5 karşılaştır. Silme izni yoksa `.parts`'ı bırak ve Murat'a Finder'da Cmd+Shift+. ile silebileceğini söyle (izni tekrar isteme).
- Kullanıcıya kısa özet: süre, ne var, dikkat edilecek bir nokta, bir sonraki adım. Revizyonda neyin değiştiğini maddele ve kalıcı olacak kararları skill'e işlemeyi teklif et.