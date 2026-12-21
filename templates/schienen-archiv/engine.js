// Schienen Archiv engine — TV-Dokumentarstil, deterministisch render(t)
// Kein HUD, keine eingebrannten Untertitel im Longform (nur Reel: window.CAPS=true).
const FPS=30;
const C={dk:'#1F3A2E',gn:'#2E5E45',sand:'#C9B98F',paper:'#F2EDE1',ink:'#111111'};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,p)=>a+(b-a)*p;
const pr=(t,a,b)=>b<=a?(t>=a?1:0):clamp((t-a)/(b-a));
const eo=p=>1-Math.pow(1-p,3);
const eio=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const eback=p=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2)};
function rng(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

const WORDS=window.WORDS;
const norm=s=>s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'');
const NW=WORDS.map(w=>norm(w.w));
const DUR=window.DUR||60;
const JOB=window.JOB||{brand:'SCHIENEN ARCHIV',kicker:'',intro:''};
let CUR=0;const MISSING=[];const SFX=[];const NOCAPS=[];const CHAPTERS=[];const SCENES=[];
function findW(ph,after){const p=ph.split(/\s+/).map(norm).filter(Boolean);
  for(let i=0;i<WORDS.length;i++){if(WORDS[i].s<after-0.01)continue;let ok=true;
    for(let j=0;j<p.length;j++){if(NW[i+j]!==p[j]){ok=false;break}}if(ok)return [i,i+p.length-1];}
  MISSING.push(ph+' @'+after.toFixed(1));return null;}
function at(ph,after){const r=findW(ph,after??CUR);return r?WORDS[r[0]].s:(after??CUR)+1}
function atE(ph,after){const r=findW(ph,after??CUR);return r?WORDS[r[1]].e:(after??CUR)+1.5}
function sfx(k,t,g=.4,extra){SFX.push(Object.assign({k,t:+Math.max(0,t).toFixed(3),g},extra||{}))}
function A(...a){const o=[];for(let i=0;i<a.length;i+=3)o.push(`${a[i]} ${(+a[i+1]).toFixed(3)} ${a[i+2]}`);return ` data-a="${o.join('|')}"`}

// ---------- Szenen
const stage=document.getElementById('stage');
function SC(start,o,build){o=o||{};let t0;
  if(typeof start==='number'){t0=start;CUR=start}
  else{const r=findW(start,CUR);const ws=r?WORDS[r[0]].s:CUR+3;CUR=ws;t0=Math.max(0,ws-(o.lead??0.25))}
  const el=document.createElement('div');el.className='sc '+(o.cls||'');el.style.display='none';stage.appendChild(el);
  const s={t0,t1:DUR,o,el,ups:[],cut:!!o.cut,u(f){this.ups.push(f)}};
  build&&build(s);
  s.anims=[...el.querySelectorAll('[data-a]')].map(e=>{const list=e.dataset.a.split('|').map(x=>{const [k,t,d]=x.split(' ');return {k,t:+t,d:+d}});
    if(list.some(x=>x.k==='draw')){e.setAttribute('pathLength','1');e.style.strokeDasharray='1';e.style.strokeDashoffset='1'}
    if(list.some(x=>x.k==='type'))e.dataset.full=e.textContent;
    if(e instanceof SVGElement&&list.some(x=>/pop|grow|up|down|left|right/.test(x.k))){e.style.transformBox='fill-box';if(!e.style.transformOrigin)e.style.transformOrigin='center'}
    return {el:e,list}});
  SCENES.push(s);return s}
// Kapitel: Abblende auf Schwarz + schlichter Serif-Titel (keine Nummer, kein Effekt)
function CH(title,phrase){const r=findW(phrase,CUR);const t=r?WORDS[r[0]].s:CUR;CHAPTERS.push({title,t});sfx('boom',t-0.2,.3);sfx('shimmer',t-.1,.18)}
const CH_IN=.45,CH_HOLD=2.6,CH_OUT=.5;

function applyAnims(s,t){for(const a of s.anims){let op=1,tx=0,ty=0,sc=1,sx=1,sy=1,clip=null;
  for(const x of a.list){const p=x.d>0?clamp((t-x.t)/x.d):(t>=x.t?1:0);const e=eo(p);
    switch(x.k){
      case 'draw':a.el.style.strokeDashoffset=1-e;break;
      case 'fade':op*=e;break;case 'out':op*=1-e;break;
      case 'up':op*=e;ty+=(1-e)*24;break;case 'down':op*=e;ty-=(1-e)*24;break;
      case 'left':op*=e;tx+=(1-e)*50;break;case 'right':op*=e;tx-=(1-e)*50;break;
      case 'pop':op*=clamp(p*3);sc*=p>=1?1:lerp(.6,1,eback(p));break;
      case 'grow':sx*=e;break;case 'growy':sy*=e;break;
      case 'wipe':clip=`inset(0 ${((1-e)*100).toFixed(2)}% 0 0)`;break;
      case 'type':{const f=a.el.dataset.full;a.el.textContent=f.slice(0,Math.round(f.length*p));break}
    }}
  a.el.style.opacity=op;a.el.style.translate=(tx||ty)?`${tx.toFixed(1)}px ${ty.toFixed(1)}px`:'';
  a.el.style.scale=(sx!==1||sy!==1)?`${(sx*sc).toFixed(4)} ${(sy*sc).toFixed(4)}`:(sc!==1?sc.toFixed(4):'');
  if(clip!==null)a.el.style.clipPath=clip;}}

// ---------- Untertitel (nur Reel): weiß, Schatten, keine Wortfarbe
const PHR=[];(function(){let cur=[];for(let i=0;i<WORDS.length;i++){const w=WORDS[i],n=WORDS[i+1];cur.push(Object.assign({i},w));
  if(cur.length>=6||/[.,;:!?]["”]?$/.test(w.w)||!n||n.s-w.e>.35){PHR.push(cur);cur=[]}}})();
PHR.forEach((p,k)=>{p.s=p[0].s;const nx=PHR[k+1];p.e=Math.min(nx?nx[0].s-0.04:1e9,p[p.length-1].e+0.6)});
const capEl=document.getElementById('caps');let capCur=-1;
const clean=w=>w.replace(/["“”]/g,'');
function renderCaps(t){if(!window.CAPS||!capEl)return;let k=-1;for(let i=0;i<PHR.length;i++){if(PHR[i].s-0.08<=t&&t<PHR[i].e){k=i;break}}
  if(NOCAPS.some(r=>t>=r[0]&&t<r[1]))k=-1;
  if(k!==capCur){capCur=k;capEl.innerHTML=k<0?'':'<div class="cl">'+PHR[k].map(w=>clean(w.w)).join(' ')+'</div>'}}

// ---------- Kapitelkarte, Korn
const card=document.getElementById('card');
card.innerHTML='<div class="ct"></div>';
const gc=document.getElementById('grain'),gx=gc.getContext('2d');const GR=[];
(function(){const r=rng(7);for(let f=0;f<6;f++){const im=gx.createImageData(gc.width,gc.height);for(let i=0;i<im.data.length;i+=4){const v=r()*255;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}GR.push(im)}})();
function chapterAt(t){for(const c of CHAPTERS){const a=c.t-CH_IN,b=c.t+CH_HOLD+CH_OUT;if(t>=a&&t<b)return c}return null}
function renderCard(t){const c=window.NOCARD?null:chapterAt(t);
  if(!c){card.style.display='none';return}
  const op=pr(t,c.t-CH_IN,c.t)*(1-pr(t,c.t+CH_HOLD,c.t+CH_HOLD+CH_OUT));
  card.style.display='flex';card.style.opacity=op.toFixed(3);
  const ct=card.firstChild;if(ct.textContent!==c.title)ct.textContent=c.title;
  const tp=pr(t,c.t-.1,c.t+.9);ct.style.opacity=(eo(tp)*(1-pr(t,c.t+CH_HOLD-.2,c.t+CH_HOLD+.3))).toFixed(3);
  ct.style.translate=`0 ${((1-eo(tp))*10).toFixed(1)}px`;}

// ---------- Hauptschleife
let SCN=null;
function finalize(){if(SCN)return;SCENES.sort((a,b)=>a.t0-b.t0);SCENES.forEach((s,i)=>{s.t1=SCENES[i+1]?SCENES[i+1].t0:DUR;s.i=i});SCN=SCENES;
  window.SFX=SFX;window.SCN_INFO=SCENES.map(s=>({t0:+s.t0.toFixed(2),t1:+s.t1.toFixed(2),cls:s.o.cls||'',name:s.o.name||''}));
  window.DIAG={missing:MISSING,scenes:SCENES.length,long:SCENES.filter(s=>s.t1-s.t0>6.05&&!CHAPTERS.some(c=>c.t>=s.t0-.5&&c.t<s.t1)).map(s=>[s.t0.toFixed(2),(s.t1-s.t0).toFixed(2),s.o.name||s.o.cls])};}
const XF=0.5;let shown=new Set();
function render(t){if(!SCN)finalize();let i=0;for(let k=0;k<SCN.length;k++){if(SCN[k].t0<=t)i=k;else break}
  const cur=SCN[i],vis=new Set([i]);const inX=!cur.cut&&i>0&&t<cur.t0+XF;if(inX)vis.add(i-1);
  for(const k of shown)if(!vis.has(k))SCN[k].el.style.display='none';
  for(const k of vis){const s=SCN[k];s.el.style.display='block';s.el.style.zIndex=k===i?2:1;
    s.el.style.opacity=k===i&&inX?eio(pr(t,cur.t0,cur.t0+XF)).toFixed(3):1;
    applyAnims(s,t);for(const f of s.ups)f(t,t-s.t0,s);}
  shown=vis;renderCaps(t);renderCard(t);
  gx.putImageData(GR[Math.floor(t*FPS)%6],0,0);}
window.render=render;
